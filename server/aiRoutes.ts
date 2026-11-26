import type { Express, Request, Response } from "express";
import { z } from "zod";
import { verifyFirebaseBearerToken } from "./_core/firebaseAuth";
import {
  answerFinancialQuestionWithAI,
  generateFinancialTipsWithAI,
  hasGeminiApiKey,
  smartParseTransactionWithAI,
} from "./ai";

const CURRENCY = z.enum(["SYP", "USD", "EUR", "GBP", "TRY"]);

const rateBuckets = new Map<string, number[]>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 45;

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(uid) ?? [];
  const active = prev.filter(ts => now - ts < WINDOW_MS);
  if (active.length >= MAX_REQUESTS_PER_WINDOW) {
    rateBuckets.set(uid, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(uid, active);
  return true;
}

const summaryContextSchema = z.object({
  currency: z.string().min(2).max(10),
  income: z.number().finite(),
  expenses: z.number().finite(),
  balance: z.number().finite(),
  savingsRate: z.number().finite(),
  averageDailySpending: z.number().finite(),
  transactionCount: z.number().int().min(0),
  topCategories: z
    .array(
      z.object({
        name: z.string().max(120),
        amount: z.number().finite(),
        sharePct: z.number().finite(),
      })
    )
    .max(10),
  budgets: z
    .array(
      z.object({
        name: z.string().max(120),
        limit: z.number().finite(),
        spent: z.number().finite(),
      })
    )
    .max(15),
  goals: z
    .array(
      z.object({
        name: z.string().max(120),
        current: z.number().finite(),
        target: z.number().finite(),
      })
    )
    .max(15),
  recentNotes: z
    .array(
      z.object({
        type: z.string().max(20),
        amount: z.number().finite(),
        note: z.string().max(200),
        date: z.string().max(30),
      })
    )
    .max(15),
});

async function requireAuthenticatedAiUser(
  req: Request,
  res: Response
): Promise<string | null> {
  const user = await verifyFirebaseBearerToken(req);
  if (!user) {
    res.status(401).json({ error: "Authentication required" });
    return null;
  }
  if (!checkRateLimit(user.uid)) {
    res
      .status(429)
      .json({ error: "Rate limit exceeded. Please try again later." });
    return null;
  }
  return user.uid;
}

function deterministicParseFallback(
  text: string,
  defaultCurrency: "SYP" | "USD" | "EUR" | "GBP" | "TRY",
  categories: Array<{ id: string; name: string; type: string }>
) {
  const amountMatch = text.match(/([0-9]+(?:[.,][0-9]+)?)/);
  const amount = amountMatch ? Number(amountMatch[1].replace(",", ".")) : null;
  const lower = text.toLowerCase();
  const currency =
    lower.includes("syp") || lower.includes("ليرة") || lower.includes("ل.س")
      ? "SYP"
      : lower.includes("try") || lower.includes("تركي")
        ? "TRY"
        : lower.includes("eur") || lower.includes("يورو")
          ? "EUR"
          : lower.includes("gbp") || lower.includes("جنيه")
            ? "GBP"
            : lower.includes("usd") || lower.includes("دولار") || lower.includes("$")
              ? "USD"
              : defaultCurrency;

  const type = /(salary|راتب|دخل|قبضت|استلمت|freelance|مكافأة|bonus)/i.test(text)
    ? ("INCOME" as const)
    : ("EXPENSE" as const);

  const occurredAt =
    lower.includes("أمس") || lower.includes("yesterday")
      ? new Date(Date.now() - 86400000)
      : new Date();

  const note = text
    .replace(amountMatch?.[0] ?? "", "")
    .replace(
      /(أنفقت|انفقت|دفعت|اشتريت|spent|paid|on|على|أمس|yesterday|syp|try|eur|gbp|usd|ليرة|سورية|يورو|جنيه|دولار|ل\.س)/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const hintMatchers: Array<[RegExp, string]> = [
    [/coffee|قهوة|مطعم|عشاء|غداء|dinner|food|طعام|أكل|سوبرماركت/i, "food"],
    [/taxi|مواصلات|بنزين|transport|سيارة|تكسي|باص/i, "transport"],
    [/bill|فاتورة|كهرباء|نت|إنترنت|ماء|utilities/i, "bills"],
    [/rent|إيجار|سكن|منزل|home/i, "home"],
    [/health|دواء|طبيب|صيدلية|صحة/i, "health"],
    [/shopping|تسوق|ملابس|شراء/i, "shopping"],
    [/salary|راتب|معاش/i, "salary"],
    [/freelance|عمل حر|مشروع/i, "freelance"],
  ];

  let matchedCatId: string | null = null;
  for (const [regex, hint] of hintMatchers) {
    if (regex.test(text)) {
      const candidate = categories.find(
        c => c.type === type && c.name.toLowerCase().includes(hint)
      );
      if (candidate) {
        matchedCatId = candidate.id;
        break;
      }
    }
  }

  return {
    amount,
    currency: currency as "SYP" | "USD" | "EUR" | "GBP" | "TRY",
    type,
    categoryId: matchedCatId,
    note: note || text.trim(),
    occurredAtISO: occurredAt.toISOString(),
    confidence: amount ? ("medium" as const) : ("low" as const),
    aiPowered: false,
  };
}

export function registerAiRoutes(app: Express) {
  app.post("/api/ai/smart-parse", async (req: Request, res: Response) => {
    const uid = await requireAuthenticatedAiUser(req, res);
    if (!uid) return;

    const parsed = z
      .object({
        text: z.string().min(2).max(500),
        defaultCurrency: CURRENCY.default("SYP"),
        categories: z
          .array(
            z.object({
              id: z.string().min(1).max(128),
              name: z.string().min(1).max(120),
              type: z.enum(["INCOME", "EXPENSE"]),
            })
          )
          .max(100),
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request payload" });
      return;
    }

    try {
      if (!hasGeminiApiKey()) {
        res.json(
          deterministicParseFallback(
            parsed.data.text,
            parsed.data.defaultCurrency,
            parsed.data.categories
          )
        );
        return;
      }
      const result = await smartParseTransactionWithAI(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "AI parsing failed",
      });
    }
  });

  app.post("/api/ai/answer", async (req: Request, res: Response) => {
    const uid = await requireAuthenticatedAiUser(req, res);
    if (!uid) return;

    const parsed = z
      .object({
        question: z.string().min(3).max(400),
        language: z.enum(["ar", "en"]).default("ar"),
        summaryContext: summaryContextSchema,
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request payload" });
      return;
    }

    try {
      if (!hasGeminiApiKey()) {
        const ctx = parsed.data.summaryContext;
        const top = ctx.topCategories[0];
        const isAr = parsed.data.language === "ar";
        const answer = top
          ? isAr
            ? `أعلى إنفاق مسجل ضمن فئة «${top.name}» بقيمة ${top.amount} ${ctx.currency} (${top.sharePct}%). إجمالي مصروفات هذا الشهر ${ctx.expenses} ${ctx.currency} ومعدل الادخار ${ctx.savingsRate}%.`
            : `Your highest category is "${top.name}" at ${top.amount} ${ctx.currency} (${top.sharePct}%). Monthly expenses total ${ctx.expenses} ${ctx.currency} with a ${ctx.savingsRate}% savings rate.`
          : isAr
            ? "لا توجد معاملات كافية للإجابة من بياناتك الحالية."
            : "Not enough transactions to answer from your current data.";
        res.json({ answer, aiPowered: false });
        return;
      }
      const result = await answerFinancialQuestionWithAI(parsed.data);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "AI advisor failed",
      });
    }
  });

  app.post("/api/ai/tips", async (req: Request, res: Response) => {
    const uid = await requireAuthenticatedAiUser(req, res);
    if (!uid) return;

    const parsed = z
      .object({
        language: z.enum(["ar", "en"]).default("ar"),
        summaryContext: summaryContextSchema,
      })
      .safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({ error: "Invalid request payload" });
      return;
    }

    try {
      if (!hasGeminiApiKey() || parsed.data.summaryContext.transactionCount === 0) {
        const ctx = parsed.data.summaryContext;
        const isAr = parsed.data.language === "ar";
        const tips: Array<{ type: string; title: string; message: string }> = [];
        if (ctx.topCategories[0]) {
          tips.push({
            type: "spending",
            title: isAr ? "أكبر بند إنفاق" : "Top spending category",
            message: isAr
              ? `فئة «${ctx.topCategories[0].name}» تشكل ${ctx.topCategories[0].sharePct}% من مصروفاتك.`
              : `"${ctx.topCategories[0].name}" accounts for ${ctx.topCategories[0].sharePct}% of expenses.`,
          });
        }
        if (ctx.income > 0) {
          tips.push({
            type: "saving",
            title: isAr ? "معدل الادخار" : "Savings rate",
            message: isAr
              ? `معدل ادخارك الشهري ${ctx.savingsRate}% (متبقٍ ${ctx.balance} ${ctx.currency}).`
              : `Monthly savings rate is ${ctx.savingsRate}% (${ctx.balance} ${ctx.currency} left).`,
          });
        }
        res.json({ tips });
        return;
      }
      const tips = await generateFinancialTipsWithAI(parsed.data);
      res.json({ tips });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : "AI insights failed",
      });
    }
  });
}
