import { GoogleGenAI, Type } from "@google/genai";

const MODEL = "gemini-4-hydrogen";

function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function formatAIError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand")
  ) {
    return new Error(
      "AI service is temporarily busy due to high demand. Please try again in a moment."
    );
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return new Error(
      "AI rate limit reached. Please wait a moment and try again."
    );
  }
  return err instanceof Error ? err : new Error(msg);
}

export interface SmartParseResult<TCat = string | number | null> {
  amount: number | null;
  currency: "SYP" | "USD" | "EUR" | "GBP" | "TRY";
  type: "EXPENSE" | "INCOME";
  categoryId: TCat;
  note: string;
  occurredAtISO: string;
  confidence: "high" | "medium" | "low";
  aiPowered: boolean;
}

export async function smartParseTransactionWithAI<
  TCat extends string | number,
>(params: {
  text: string;
  categories: Array<{ id: TCat; name: string; type: string }>;
  defaultCurrency: "SYP" | "USD" | "EUR" | "GBP" | "TRY";
}): Promise<SmartParseResult<TCat | null>> {
  const ai = getAIClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  const nowISO = new Date().toISOString();
  const categoryList = params.categories
    .map(c => `- id="${String(c.id)}", name="${c.name}", type=${c.type}`)
    .join("\n");

  const prompt = [
    `Parse this personal finance entry (may be Arabic, English, or mixed) into structured JSON.`,
    `Current ISO date/time: ${nowISO}`,
    `User default currency: ${params.defaultCurrency}`,
    `Available categories:`,
    categoryList || "(none)",
    ``,
    `Entry text: """${params.text}"""`,
    ``,
    `Rules:`,
    `- Extract numeric amount if present (null if impossible to infer).`,
    `- Detect currency from text (ليرة/ل.س/SYP -> SYP, دولار/$/USD -> USD, يورو/€/EUR -> EUR, جنيه/£/GBP -> GBP, تركي/TRY/TL -> TRY). Default to ${params.defaultCurrency} if unspecified.`,
    `- Detect type: INCOME if salary, bonus, gift received, freelance payment, راتب، دخل، قبضت، استلمت; otherwise EXPENSE.`,
    `- Pick best matching categoryId string exactly from the provided list matching the detected type, or null if none fit.`,
    `- Return clean concise note/description without redundant currency words.`,
    `- Return occurredAtISO (adjust to yesterday if text says أمس/yesterday, otherwise current ISO date/time).`,
  ].join("\n");

  let response;
  try {
    response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amount: { type: Type.NUMBER, nullable: true },
            currency: {
              type: Type.STRING,
              enum: ["SYP", "USD", "EUR", "GBP", "TRY"],
            },
            type: { type: Type.STRING, enum: ["EXPENSE", "INCOME"] },
            categoryId: { type: Type.STRING, nullable: true },
            note: { type: Type.STRING },
            occurredAtISO: { type: Type.STRING },
            confidence: { type: Type.STRING, enum: ["high", "medium", "low"] },
          },
          required: ["currency", "type", "note", "occurredAtISO", "confidence"],
        },
      },
    });
  } catch (err) {
    throw formatAIError(err);
  }

  const rawText = response.text?.trim() ?? "{}";
  const parsed = JSON.parse(rawText);

  const matchedCat =
    parsed.categoryId != null
      ? params.categories.find(
          c => String(c.id) === String(parsed.categoryId)
        )
      : undefined;

  return {
    amount:
      typeof parsed.amount === "number" && parsed.amount > 0
        ? parsed.amount
        : null,
    currency: (["SYP", "USD", "EUR", "GBP", "TRY"].includes(parsed.currency)
      ? parsed.currency
      : params.defaultCurrency) as SmartParseResult["currency"],
    type: parsed.type === "INCOME" ? "INCOME" : "EXPENSE",
    categoryId: matchedCat ? matchedCat.id : null,
    note:
      typeof parsed.note === "string" && parsed.note.trim()
        ? parsed.note.trim()
        : params.text.trim(),
    occurredAtISO:
      typeof parsed.occurredAtISO === "string" &&
      !Number.isNaN(Date.parse(parsed.occurredAtISO))
        ? parsed.occurredAtISO
        : nowISO,
    confidence: ["high", "medium", "low"].includes(parsed.confidence)
      ? parsed.confidence
      : "medium",
    aiPowered: true,
  };
}

export interface FinancialSummaryContext {
  currency: string;
  income: number;
  expenses: number;
  balance: number;
  savingsRate: number;
  averageDailySpending: number;
  transactionCount: number;
  topCategories: Array<{ name: string; amount: number; sharePct: number }>;
  budgets: Array<{ name: string; limit: number; spent: number }>;
  goals: Array<{ name: string; current: number; target: number }>;
  recentNotes: Array<{
    type: string;
    amount: number;
    note: string;
    date: string;
  }>;
}

export async function answerFinancialQuestionWithAI(params: {
  question: string;
  language: "ar" | "en";
  summaryContext: FinancialSummaryContext;
}): Promise<{ answer: string; aiPowered: boolean }> {
  const ai = getAIClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  const langLabel = params.language === "ar" ? "Arabic" : "English";
  const prompt = [
    `You are a concise, grounded personal finance advisor inside Mamo Finance.`,
    `Respond strictly in ${langLabel}.`,
    `Base all numbers and facts exclusively on the user's real financial snapshot below.`,
    `Keep your answer practical, accurate, warm, and under 120 words. Use exact numbers with the currency ${params.summaryContext.currency}.`,
    ``,
    `Financial Snapshot (JSON):`,
    JSON.stringify(params.summaryContext),
    ``,
    `User Question: "${params.question}"`,
  ].join("\n");

  let response;
  try {
    response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
    });
  } catch (err) {
    throw formatAIError(err);
  }

  return {
    answer:
      response.text?.trim() ||
      (params.language === "ar"
        ? "تعذر تحليل البيانات في الوقت الحالي."
        : "Unable to analyze data right now."),
    aiPowered: true,
  };
}

export interface FinancialTipItem {
  type: "spending" | "saving" | "budget" | "goal";
  title: string;
  message: string;
}

export async function generateFinancialTipsWithAI(params: {
  language: "ar" | "en";
  summaryContext: FinancialSummaryContext;
}): Promise<FinancialTipItem[]> {
  const ai = getAIClient();
  if (!ai) {
    throw new Error("GEMINI_API_KEY_NOT_CONFIGURED");
  }

  const langLabel = params.language === "ar" ? "Arabic" : "English";
  const prompt = [
    `Generate 3 specific, actionable personal finance insights in ${langLabel} based strictly on this user's real data:`,
    JSON.stringify(params.summaryContext),
    `Each insight must reference real amounts/categories/budgets/goals from the snapshot when available.`,
  ].join("\n");

  let response;
  try {
    response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: {
                type: Type.STRING,
                enum: ["spending", "saving", "budget", "goal"],
              },
              title: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ["type", "title", "message"],
          },
        },
      },
    });
  } catch (err) {
    throw formatAIError(err);
  }

  const parsed = JSON.parse(response.text?.trim() ?? "[]");
  if (!Array.isArray(parsed)) return [];
  return parsed.slice(0, 3);
}
