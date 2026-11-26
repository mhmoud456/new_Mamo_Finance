import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  getDb,
  ensureUserDefaults,
  categories,
  paymentMethods,
  transactions,
  budgets,
  financialGoals,
  recurringTransactions,
  userSettings,
  eq,
  and,
  asc,
  desc,
  gte,
  lte,
  sql,
} from "./db";
import {
  BASE_CURRENCY,
  DEFAULT_EXCHANGE_RATES,
  DEFAULT_USD_TO_SYP_RATE,
  convertToBaseCurrency,
  type CustomExchangeRates,
} from "./currency";
import { memoryStore } from "./memoryStore";
import {
  answerFinancialQuestionWithAI,
  generateFinancialTipsWithAI,
  hasGeminiApiKey,
  smartParseTransactionWithAI,
  type FinancialSummaryContext,
} from "./ai";

const typeSchema = z.enum(["INCOME", "EXPENSE"]);
const currencySchema = z.enum(["USD", "EUR", "GBP", "TRY", "SYP"]);
const transactionInput = z.object({
  amount: z.coerce.number().positive(),
  currency: currencySchema,
  type: typeSchema,
  categoryId: z.number().int().positive().nullable().optional(),
  paymentMethodId: z.number().int().positive().nullable().optional(),
  occurredAt: z.coerce.date(),
  note: z.string().max(1000).optional(),
  tags: z.string().max(500).optional(),
});

async function getDbOrMemory(userId: number) {
  const db = await getDb();
  await ensureUserDefaults(userId);
  return db;
}

async function settingsFor(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: number
) {
  if (!db) {
    const row = memoryStore.userSettings.find(s => s.userId === userId);
    const customRates: CustomExchangeRates = {
      eurToSypRate: row?.eurToSypRate ? Number(row.eurToSypRate) : DEFAULT_EXCHANGE_RATES.EUR,
      gbpToSypRate: row?.gbpToSypRate ? Number(row.gbpToSypRate) : DEFAULT_EXCHANGE_RATES.GBP,
      tryToSypRate: row?.tryToSypRate ? Number(row.tryToSypRate) : DEFAULT_EXCHANGE_RATES.TRY,
    };
    return {
      language: (row?.language === "en" ? "en" : "ar") as "ar" | "en",
      defaultCurrency: row?.defaultCurrency ?? BASE_CURRENCY,
      usdToSypRate: Number(row?.usdToSypRate ?? DEFAULT_USD_TO_SYP_RATE),
      customRates,
    };
  }
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  const raw = row as any;
  const hasAnyCustom =
    raw?.eurToSypRate != null ||
    raw?.gbpToSypRate != null ||
    raw?.tryToSypRate != null;
  const customRates: CustomExchangeRates | undefined = hasAnyCustom
    ? {
        eurToSypRate: raw?.eurToSypRate ? Number(raw.eurToSypRate) : undefined,
        gbpToSypRate: raw?.gbpToSypRate ? Number(raw.gbpToSypRate) : undefined,
        tryToSypRate: raw?.tryToSypRate ? Number(raw.tryToSypRate) : undefined,
      }
    : undefined;
  return {
    language: (row?.language === "en" ? "en" : "ar") as "ar" | "en",
    defaultCurrency: row?.defaultCurrency ?? BASE_CURRENCY,
    usdToSypRate: Number(row?.usdToSypRate ?? DEFAULT_USD_TO_SYP_RATE),
    customRates,
  };
}

function asBaseRow(
  row: any,
  usdToSypRate: number,
  customRates?: CustomExchangeRates
) {
  const converted = convertToBaseCurrency(
    Number(row.amount),
    row.currency,
    usdToSypRate,
    customRates
  );
  return converted === null
    ? {
        ...row,
        originalAmount: row.amount,
        originalCurrency: row.currency,
        sourceCurrency: row.currency,
        convertedAmount: null,
      }
    : {
        ...row,
        originalAmount: row.amount,
        originalCurrency: row.currency,
        amount: converted.toFixed(2),
        currency: BASE_CURRENCY,
        sourceCurrency: row.currency,
        convertedAmount: converted,
      };
}

async function getAllUserTransactions(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: number
) {
  if (!db) {
    return memoryStore.transactions.filter(t => t.userId === userId);
  }
  return db.select().from(transactions).where(eq(transactions.userId, userId));
}

async function baseTransactionRows(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: number,
  usdToSypRate: number,
  customRates?: CustomExchangeRates,
  type?: "INCOME" | "EXPENSE"
) {
  const rows = await getAllUserTransactions(db, userId);
  return rows
    .map((row: any) => asBaseRow(row, usdToSypRate, customRates))
    .filter(
      (row: any) => row.convertedAmount !== null && (!type || row.type === type)
    );
}

async function buildFinancialContext(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: number,
  currency: z.infer<typeof currencySchema>
): Promise<FinancialSummaryContext> {
  const { usdToSypRate, customRates } = await settingsFor(db, userId);
  const allTx = await getAllUserTransactions(db, userId);
  const catRows = !db
    ? memoryStore.categories.filter(c => c.userId === userId)
    : await db.select().from(categories).where(eq(categories.userId, userId));
  const catMap = new Map(catRows.map(c => [c.id, c.name]));

  const mapped =
    currency === BASE_CURRENCY
      ? allTx
          .map(r => asBaseRow(r, usdToSypRate, customRates))
          .filter(r => r.convertedAmount != null)
      : allTx.filter(r => r.currency === currency);

  const getVal = (r: any) =>
    currency === BASE_CURRENCY ? Number(r.convertedAmount ?? 0) : Number(r.amount);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const monthTx = mapped.filter(
    r => new Date(r.occurredAt) >= monthStart && new Date(r.occurredAt) < monthEnd
  );

  const income = monthTx
    .filter(r => r.type === "INCOME")
    .reduce((s, r) => s + getVal(r), 0);
  const expenses = monthTx
    .filter(r => r.type === "EXPENSE")
    .reduce((s, r) => s + getVal(r), 0);

  const byCat = new Map<string, number>();
  const expenseRows = mapped.filter(r => r.type === "EXPENSE");
  const totalExpAll = expenseRows.reduce((s, r) => s + getVal(r), 0);
  for (const r of expenseRows) {
    const label = r.categoryId ? (catMap.get(r.categoryId) ?? "Other") : "Uncategorized";
    byCat.set(label, (byCat.get(label) ?? 0) + getVal(r));
  }
  const topCategories = Array.from(byCat.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, amount]) => ({
      name,
      amount: Number(amount.toFixed(2)),
      sharePct: Number(((amount / Math.max(totalExpAll, 1)) * 100).toFixed(1)),
    }));

  const activeDays = Math.max(
    1,
    new Set(expenseRows.map(r => new Date(r.occurredAt).toISOString().slice(0, 10))).size
  );

  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rawBudgets = !db
    ? memoryStore.budgets.filter(b => b.userId === userId && b.month === monthStr)
    : await db
        .select()
        .from(budgets)
        .where(and(eq(budgets.userId, userId), eq(budgets.month, monthStr)));

  const budgetList = rawBudgets
    .filter(b => (currency === BASE_CURRENCY ? true : b.currency === currency))
    .map(b => {
      const limit =
        currency === BASE_CURRENCY
          ? (convertToBaseCurrency(Number(b.amount), b.currency, usdToSypRate, customRates) ?? 0)
          : Number(b.amount);
      const spent = monthTx
        .filter(
          t => t.type === "EXPENSE" && (b.categoryId == null || t.categoryId === b.categoryId)
        )
        .reduce((s, t) => s + getVal(t), 0);
      return { name: b.name, limit: Number(limit.toFixed(2)), spent: Number(spent.toFixed(2)) };
    });

  const rawGoals = !db
    ? memoryStore.financialGoals.filter(g => g.userId === userId)
    : await db.select().from(financialGoals).where(eq(financialGoals.userId, userId));
  const goalList = rawGoals.slice(0, 5).map(g => ({
    name: g.name,
    current: Number(g.currentAmount),
    target: Number(g.targetAmount),
  }));

  const recentNotes = mapped
    .slice()
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
    .slice(0, 8)
    .map(r => ({
      type: r.type,
      amount: Number(getVal(r).toFixed(2)),
      note: r.note ?? (r.categoryId ? catMap.get(r.categoryId) ?? "" : ""),
      date: new Date(r.occurredAt).toISOString().slice(0, 10),
    }));

  return {
    currency,
    income: Number(income.toFixed(2)),
    expenses: Number(expenses.toFixed(2)),
    balance: Number((income - expenses).toFixed(2)),
    savingsRate: income > 0 ? Number((((income - expenses) / income) * 100).toFixed(1)) : 0,
    averageDailySpending: Number((totalExpAll / activeDays).toFixed(2)),
    transactionCount: mapped.length,
    topCategories,
    budgets: budgetList,
    goals: goalList,
    recentNotes,
  };
}

function deterministicFallbackParse(
  text: string,
  defaultCurrency: "SYP" | "USD" | "EUR" | "GBP" | "TRY",
  userCategories: Array<{ id: number; name: string; type: string }>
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

  const isIncome = /(salary|راتب|دخل|قبضت|استلمت|freelance|مكافأة|bonus)/i.test(text);
  const type = isIncome ? ("INCOME" as const) : ("EXPENSE" as const);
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

  let matchedCatId: number | null = null;
  for (const [regex, hint] of hintMatchers) {
    if (regex.test(text)) {
      const candidate = userCategories.find(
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

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  categories: router({
    list: protectedProcedure
      .input(z.object({ type: typeSchema.optional() }).optional())
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          return memoryStore.categories
            .filter(
              c =>
                c.userId === ctx.user.id &&
                (!input?.type || c.type === input.type)
            )
            .sort((a, b) => a.name.localeCompare(b.name));
        }
        return db
          .select()
          .from(categories)
          .where(
            input?.type
              ? and(
                  eq(categories.userId, ctx.user.id),
                  eq(categories.type, input.type)
                )
              : eq(categories.userId, ctx.user.id)
          )
          .orderBy(asc(categories.name));
      }),
    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1).max(120),
          type: typeSchema,
          color: z.string().max(20).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const row = memoryStore.createCategory(ctx.user.id, input);
          return { id: row.id };
        }
        const [row] = await db
          .insert(categories)
          .values({ ...input, userId: ctx.user.id })
          .$returningId();
        return { id: row.id };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.removeCategory(ctx.user.id, input.id);
          return { success: true };
        }
        await db
          .delete(categories)
          .where(
            and(
              eq(categories.id, input.id),
              eq(categories.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
  }),
  paymentMethods: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDbOrMemory(ctx.user.id);
      if (!db) {
        return memoryStore.paymentMethods
          .filter(p => p.userId === ctx.user.id)
          .sort((a, b) => a.name.localeCompare(b.name));
      }
      return db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.userId, ctx.user.id))
        .orderBy(asc(paymentMethods.name));
    }),
  }),
  transactions: router({
    list: protectedProcedure
      .input(
        z
          .object({
            search: z.string().optional(),
            type: typeSchema.optional(),
            categoryId: z.number().int().positive().optional(),
            currency: currencySchema.default(BASE_CURRENCY),
            from: z.coerce.date().optional(),
            to: z.coerce.date().optional(),
            sort: z
              .enum(["newest", "oldest", "highest", "lowest"])
              .default("newest"),
            limit: z.number().int().min(1).max(200).default(100),
          })
          .optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        let rows: any[];

        if (!db) {
          rows = memoryStore.transactions.filter(t => {
            if (t.userId !== ctx.user.id) return false;
            if (input?.type && t.type !== input.type) return false;
            if (input?.categoryId && t.categoryId !== input.categoryId)
              return false;
            if (input?.from && new Date(t.occurredAt) < input.from) return false;
            if (input?.to && new Date(t.occurredAt) > input.to) return false;
            if (input?.search) {
              const q = input.search.toLowerCase();
              const matchNote = (t.note ?? "").toLowerCase().includes(q);
              const matchTags = (t.tags ?? "").toLowerCase().includes(q);
              if (!matchNote && !matchTags) return false;
            }
            return true;
          });
          rows = rows.slice().sort((a, b) => {
            if (input?.sort === "oldest") {
              return (
                new Date(a.occurredAt).getTime() -
                new Date(b.occurredAt).getTime()
              );
            }
            if (input?.sort === "highest") {
              const va =
                (input?.currency ?? BASE_CURRENCY) === BASE_CURRENCY
                  ? (convertToBaseCurrency(Number(a.amount), a.currency, usdToSypRate, customRates) ?? Number(a.amount))
                  : Number(a.amount);
              const vb =
                (input?.currency ?? BASE_CURRENCY) === BASE_CURRENCY
                  ? (convertToBaseCurrency(Number(b.amount), b.currency, usdToSypRate, customRates) ?? Number(b.amount))
                  : Number(b.amount);
              return vb - va;
            }
            if (input?.sort === "lowest") {
              const va =
                (input?.currency ?? BASE_CURRENCY) === BASE_CURRENCY
                  ? (convertToBaseCurrency(Number(a.amount), a.currency, usdToSypRate, customRates) ?? Number(a.amount))
                  : Number(a.amount);
              const vb =
                (input?.currency ?? BASE_CURRENCY) === BASE_CURRENCY
                  ? (convertToBaseCurrency(Number(b.amount), b.currency, usdToSypRate, customRates) ?? Number(b.amount))
                  : Number(b.amount);
              return va - vb;
            }
            return (
              new Date(b.occurredAt).getTime() -
              new Date(a.occurredAt).getTime()
            );
          });
          rows = rows.slice(0, input?.limit ?? 100);
        } else {
          const filters = [eq(transactions.userId, ctx.user.id)];
          if (input?.type) filters.push(eq(transactions.type, input.type));
          if (input?.categoryId)
            filters.push(eq(transactions.categoryId, input.categoryId));
          if (input?.from)
            filters.push(gte(transactions.occurredAt, input.from));
          if (input?.to) filters.push(lte(transactions.occurredAt, input.to));
          if (input?.search)
            filters.push(
              sql`(${transactions.note} LIKE ${`%${input.search}%`} OR ${transactions.tags} LIKE ${`%${input.search}%`})` as any
            );
          rows = await db
            .select()
            .from(transactions)
            .where(and(...filters))
            .orderBy(
              input?.sort === "oldest"
                ? asc(transactions.occurredAt)
                : input?.sort === "highest"
                  ? desc(transactions.amount)
                  : input?.sort === "lowest"
                    ? asc(transactions.amount)
                    : desc(transactions.occurredAt)
            )
            .limit(input?.limit ?? 100);
        }

        return (input?.currency ?? BASE_CURRENCY) === BASE_CURRENCY
          ? rows.map(row => asBaseRow(row, usdToSypRate, customRates))
          : rows.filter(row => row.currency === input?.currency);
      }),
    create: protectedProcedure
      .input(transactionInput)
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const row = memoryStore.createTransaction(ctx.user.id, input);
          return { id: row.id };
        }
        const [row] = await db
          .insert(transactions)
          .values({
            ...input,
            amount: String(input.amount),
            userId: ctx.user.id,
            categoryId: input.categoryId ?? null,
            paymentMethodId: input.paymentMethodId ?? null,
          })
          .$returningId();
        return { id: row.id };
      }),
    update: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), data: transactionInput }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.updateTransaction(ctx.user.id, input.id, input.data);
          return { success: true };
        }
        await db
          .update(transactions)
          .set({
            ...input.data,
            amount: String(input.data.amount),
            categoryId: input.data.categoryId ?? null,
            paymentMethodId: input.data.paymentMethodId ?? null,
          })
          .where(
            and(
              eq(transactions.id, input.id),
              eq(transactions.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.removeTransaction(ctx.user.id, input.id);
          return { success: true };
        }
        await db
          .delete(transactions)
          .where(
            and(
              eq(transactions.id, input.id),
              eq(transactions.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
    quickParse: protectedProcedure
      .input(z.object({ text: z.string().min(2) }))
      .query(({ input }) => {
        const match = input.text.match(/([0-9]+(?:[.,][0-9]+)?)/);
        const amount = match ? Number(match[1].replace(",", ".")) : null;
        const description = input.text.replace(match?.[0] ?? "", "").trim();
        return { amount, description, needsConfirmation: true };
      }),
  }),
  dashboard: router({
    summary: protectedProcedure
      .input(
        z.object({ currency: currencySchema.default(BASE_CURRENCY) }).optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        let executedRecurringCount = 0;
        if (!db) {
          executedRecurringCount = memoryStore.processDueRecurring(ctx.user.id);
        }
        const currency = input?.currency ?? BASE_CURRENCY;
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const rawRows = await getAllUserTransactions(db, ctx.user.id);
        const sortedRows = rawRows
          .slice()
          .sort(
            (a, b) =>
              new Date(b.occurredAt).getTime() -
              new Date(a.occurredAt).getTime()
          );
        const rows =
          currency === BASE_CURRENCY
            ? sortedRows.map(row => asBaseRow(row, usdToSypRate, customRates))
            : sortedRows.filter(row => row.currency === currency);
        const value = (row: any) =>
          currency === BASE_CURRENCY ? row.convertedAmount : Number(row.amount);
        const monthRows = rows.filter(
          r => new Date(r.occurredAt) >= start && new Date(r.occurredAt) < end
        );
        const income = monthRows
          .filter(r => r.type === "INCOME")
          .reduce((s, r) => s + (value(r) ?? 0), 0);
        const expenses = monthRows
          .filter(r => r.type === "EXPENSE")
          .reduce((s, r) => s + (value(r) ?? 0), 0);
        const todayKey = now.toDateString();
        const todayExpenses = rows
          .filter(
            r =>
              r.type === "EXPENSE" &&
              new Date(r.occurredAt).toDateString() === todayKey
          )
          .reduce((s, r) => s + (value(r) ?? 0), 0);
        const categoryMap = new Map<string, number>();
        for (const r of monthRows.filter(r => r.type === "EXPENSE")) {
          const amount = value(r);
          if (amount == null) continue;
          const key = String(r.categoryId ?? "Uncategorized");
          categoryMap.set(key, (categoryMap.get(key) ?? 0) + amount);
        }
        const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const budgetRows = !db
          ? memoryStore.budgets.filter(
              b =>
                b.userId === ctx.user.id &&
                b.month === monthStr &&
                (currency === BASE_CURRENCY ? true : b.currency === currency)
            )
          : await db
              .select()
              .from(budgets)
              .where(
                and(
                  eq(budgets.userId, ctx.user.id),
                  eq(budgets.month, monthStr),
                  eq(budgets.currency, currency)
                )
              );
        const goals = !db
          ? memoryStore.financialGoals.filter(
              g =>
                g.userId === ctx.user.id &&
                (currency === BASE_CURRENCY ? true : g.currency === currency)
            )
          : await db
              .select()
              .from(financialGoals)
              .where(
                and(
                  eq(financialGoals.userId, ctx.user.id),
                  eq(financialGoals.currency, currency)
                )
              );
        return {
          currency,
          baseCurrency: BASE_CURRENCY,
          usdToSypRate,
          balance: income - expenses,
          income,
          expenses,
          savings: income - expenses,
          todayExpenses,
          recent: rows.slice(0, 6),
          spendingByCategory: Array.from(categoryMap.entries()).map(
            ([categoryId, amount]) => ({ categoryId, amount })
          ),
          budgets: budgetRows,
          goals,
          executedRecurringCount,
        };
      }),
    analytics: protectedProcedure
      .input(
        z.object({ currency: currencySchema.default(BASE_CURRENCY) }).optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const currency = input?.currency ?? BASE_CURRENCY;
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        const rawRows = (await getAllUserTransactions(db, ctx.user.id))
          .slice()
          .sort(
            (a, b) =>
              new Date(a.occurredAt).getTime() -
              new Date(b.occurredAt).getTime()
          );
        const rows =
          currency === BASE_CURRENCY
            ? rawRows.map(row => asBaseRow(row, usdToSypRate, customRates))
            : rawRows.filter(row => row.currency === currency);
        const value = (row: any) =>
          currency === BASE_CURRENCY ? row.convertedAmount : Number(row.amount);
        const expenses = rows.filter(
          r => r.type === "EXPENSE" && value(r) != null
        );
        const incomes = rows.filter(
          r => r.type === "INCOME" && value(r) != null
        );
        const daily = new Map<string, number>();
        const monthly = new Map<string, { income: number; expenses: number }>();
        for (const row of rows) {
          const amount = value(row);
          if (amount == null) continue;
          const d = new Date(row.occurredAt).toISOString().slice(0, 10);
          const m = d.slice(0, 7);
          if (row.type === "EXPENSE") daily.set(d, (daily.get(d) ?? 0) + amount);
          const current = monthly.get(m) ?? { income: 0, expenses: 0 };
          current[row.type === "INCOME" ? "income" : "expenses"] += amount;
          monthly.set(m, current);
        }
        const totalExpenses = expenses.reduce(
          (s, r) => s + (value(r) ?? 0),
          0
        );
        const totalIncome = incomes.reduce((s, r) => s + (value(r) ?? 0), 0);
        const days = Math.max(
          1,
          new Set(
            expenses.map(r => new Date(r.occurredAt).toISOString().slice(0, 10))
          ).size
        );
        return {
          currency,
          baseCurrency: BASE_CURRENCY,
          usdToSypRate,
          averageDailySpending: totalExpenses / days,
          savingsRate: totalIncome
            ? ((totalIncome - totalExpenses) / totalIncome) * 100
            : 0,
          largestExpenses: expenses
            .slice()
            .sort((a, b) => (value(b) ?? 0) - (value(a) ?? 0))
            .slice(0, 5),
          spendingOverTime: Array.from(daily.entries()).map(
            ([date, amount]) => ({ date, amount })
          ),
          monthlyComparison: Array.from(monthly.entries()).map(
            ([month, values]) => ({ month, ...values })
          ),
        };
      }),
  }),
  assistant: router({
    status: protectedProcedure.query(() => ({
      aiConfigured: hasGeminiApiKey(),
    })),
    parseExpense: protectedProcedure
      .input(z.object({ text: z.string().min(3) }))
      .query(({ input }) => {
        const match = input.text.match(/([0-9]+(?:[.,][0-9]+)?)/);
        const amount = match ? Number(match[1].replace(",", ".")) : null;
        const lower = input.text.toLowerCase();
        const currency =
          lower.includes("syp") ||
          lower.includes("ليرة") ||
          lower.includes("ل.س")
            ? "SYP"
            : lower.includes("try") || lower.includes("تركي")
              ? "TRY"
              : lower.includes("eur") || lower.includes("يورو")
                ? "EUR"
                : lower.includes("gbp") || lower.includes("جنيه")
                  ? "GBP"
                  : lower.includes("usd") || lower.includes("دولار")
                    ? "USD"
                    : "SYP";
        const date =
          lower.includes("أمس") || lower.includes("yesterday")
            ? new Date(Date.now() - 86400000)
            : new Date();
        const description = input.text
          .replace(match?.[0] ?? "", "")
          .replace(
            /(أنفقت|انفقت|spent|on|على|أمس|yesterday|syp|try|eur|gbp|usd|ليرة|يورو|جنيه|دولار)/gi,
            " "
          )
          .replace(/\s+/g, " ")
          .trim();
        const categoryHint =
          /coffee|قهوة|مطعم|عشاء|غداء|dinner|food|طعام/i.test(description)
            ? "food"
            : /taxi|مواصلات|بنزين|transport/i.test(description)
              ? "transport"
              : /rent|إيجار|سكن/i.test(description)
                ? "housing"
                : /salary|راتب|دخل/i.test(description)
                  ? "income"
                  : null;
        return {
          amount,
          currency,
          description,
          categoryHint,
          occurredAt: date,
          needsConfirmation: true,
        };
      }),
    smartParse: protectedProcedure
      .input(
        z.object({
          text: z.string().min(2).max(500),
          defaultCurrency: currencySchema.default(BASE_CURRENCY),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const userCats = !db
          ? memoryStore.categories.filter(c => c.userId === ctx.user.id)
          : await db
              .select()
              .from(categories)
              .where(eq(categories.userId, ctx.user.id));

        if (!hasGeminiApiKey()) {
          return deterministicFallbackParse(
            input.text,
            input.defaultCurrency,
            userCats.map(c => ({ id: c.id, name: c.name, type: c.type }))
          );
        }

        return await smartParseTransactionWithAI({
          text: input.text,
          categories: userCats.map(c => ({ id: c.id, name: c.name, type: c.type })),
          defaultCurrency: input.defaultCurrency,
        });
      }),
    answerQuestion: protectedProcedure
      .input(
        z.object({
          question: z.string().min(3),
          currency: currencySchema.default(BASE_CURRENCY),
          language: z.enum(["ar", "en"]).optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const { language: userLang, usdToSypRate, customRates } = await settingsFor(
          db,
          ctx.user.id
        );
        const lang = input.language ?? userLang;
        const summaryContext = await buildFinancialContext(
          db,
          ctx.user.id,
          input.currency
        );

        if (hasGeminiApiKey()) {
          const aiRes = await answerFinancialQuestionWithAI({
            question: input.question,
            language: lang,
            summaryContext,
          });
          return {
            question: input.question,
            answer: aiRes.answer,
            basedOnTransactions: summaryContext.transactionCount,
            aiPowered: true,
          };
        }

        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const scoped = /هذا الشهر|الشهر الحالي|this month/i.test(
          input.question
        );
        const allUserTx = await getAllUserTransactions(db, ctx.user.id);
        const rawRows =
          input.currency === BASE_CURRENCY
            ? await baseTransactionRows(
                db,
                ctx.user.id,
                usdToSypRate,
                customRates,
                "EXPENSE"
              )
            : allUserTx.filter(
                t => t.currency === input.currency && t.type === "EXPENSE"
              );
        const rows = rawRows.filter(
          (row: any) => !scoped || new Date(row.occurredAt) >= monthStart
        );
        const categoryRows = !db
          ? memoryStore.categories.filter(c => c.userId === ctx.user.id)
          : await db
              .select()
              .from(categories)
              .where(eq(categories.userId, ctx.user.id));
        const names = new Map(
          categoryRows.map(category => [category.id, category.name])
        );
        const byCategory = new Map<string, number>();
        for (const row of rows) {
          const amount =
            input.currency === BASE_CURRENCY
              ? Number((row as any).convertedAmount)
              : Number(row.amount);
          const key =
            row.categoryId == null
              ? lang === "ar"
                ? "غير مصنف"
                : "Uncategorized"
              : (names.get(row.categoryId) ??
                (lang === "ar" ? "غير مصنف" : "Uncategorized"));
          byCategory.set(key, (byCategory.get(key) ?? 0) + amount);
        }
        const top = Array.from(byCategory.entries()).sort(
          (a, b) => b[1] - a[1]
        )[0];

        const answerText = top
          ? lang === "ar"
            ? `أعلى إنفاق${scoped ? " هذا الشهر" : " مسجل"} كان ضمن فئة «${top[0]}» بقيمة ${top[1].toFixed(2)} ${input.currency}. إجمالي مصروفات هذا الشهر ${summaryContext.expenses.toFixed(2)} ${input.currency} ومعدل الادخار ${summaryContext.savingsRate}%.`
            : `Your highest spending${scoped ? " this month" : " recorded"} was in "${top[0]}" at ${top[1].toFixed(2)} ${input.currency}. Monthly expenses total ${summaryContext.expenses.toFixed(2)} ${input.currency} with a ${summaryContext.savingsRate}% savings rate.`
          : lang === "ar"
            ? "لا توجد معاملات كافية للإجابة من بياناتك الحالية."
            : "Not enough transactions to answer from your current data.";

        return {
          question: input.question,
          answer: answerText,
          basedOnTransactions: rows.length,
          aiPowered: false,
        };
      }),
    tips: protectedProcedure
      .input(
        z
          .object({
            currency: currencySchema.default(BASE_CURRENCY),
            language: z.enum(["ar", "en"]).optional(),
          })
          .optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const currency = input?.currency ?? BASE_CURRENCY;
        const { language: userLang, usdToSypRate, customRates } = await settingsFor(
          db,
          ctx.user.id
        );
        const lang = input?.language ?? userLang;
        const summaryContext = await buildFinancialContext(
          db,
          ctx.user.id,
          currency
        );

        if (hasGeminiApiKey() && summaryContext.transactionCount > 0) {
          return await generateFinancialTipsWithAI({
            language: lang,
            summaryContext,
          });
        }

        const allUserTx = await getAllUserTransactions(db, ctx.user.id);
        const rows =
          currency === BASE_CURRENCY
            ? await baseTransactionRows(
                db,
                ctx.user.id,
                usdToSypRate,
                customRates,
                "EXPENSE"
              )
            : allUserTx.filter(
                t => t.currency === currency && t.type === "EXPENSE"
              );
        const total = rows.reduce(
          (sum: number, row: any) =>
            sum +
            (currency === BASE_CURRENCY
              ? Number(row.convertedAmount)
              : Number(row.amount)),
          0
        );
        const categoryRows = !db
          ? memoryStore.categories.filter(c => c.userId === ctx.user.id)
          : await db
              .select()
              .from(categories)
              .where(eq(categories.userId, ctx.user.id));
        const names = new Map(categoryRows.map(c => [c.id, c.name]));
        const byCategory = new Map<string, number>();
        for (const row of rows) {
          const amount =
            currency === BASE_CURRENCY
              ? Number((row as any).convertedAmount)
              : Number(row.amount);
          const key = row.categoryId
            ? (names.get(row.categoryId) ?? String(row.categoryId))
            : lang === "ar"
              ? "غير مصنف"
              : "Uncategorized";
          byCategory.set(key, (byCategory.get(key) ?? 0) + amount);
        }
        const top = Array.from(byCategory.entries()).sort(
          (a, b) => b[1] - a[1]
        )[0];

        const tipsList: Array<{ type: string; title?: string; message: string }> = [];
        if (top) {
          tipsList.push({
            type: "largest_category",
            title: lang === "ar" ? "أكبر بند إنفاق" : "Top spending category",
            message:
              lang === "ar"
                ? `الفئة «${top[0]}» تمثل ${((top[1] / Math.max(total, 1)) * 100).toFixed(1)}% من مصروفاتك المسجلة.`
                : `"${top[0]}" accounts for ${((top[1] / Math.max(total, 1)) * 100).toFixed(1)}% of your recorded expenses.`,
          });
        }
        if (summaryContext.income > 0) {
          tipsList.push({
            type: "saving",
            title: lang === "ar" ? "معدل الادخار الشهري" : "Monthly savings rate",
            message:
              lang === "ar"
                ? `معدل ادخارك هذا الشهر يبلغ ${summaryContext.savingsRate}% (رصيد متبقٍ ${summaryContext.balance.toFixed(0)} ${currency}).`
                : `Your savings rate this month is ${summaryContext.savingsRate}% (${summaryContext.balance.toFixed(0)} ${currency} remaining).`,
          });
        }
        return tipsList;
      }),
    alerts: protectedProcedure
      .input(
        z.object({ currency: currencySchema.default(BASE_CURRENCY) }).optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const currency = input?.currency ?? BASE_CURRENCY;
        const month = new Date().toISOString().slice(0, 7);
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        const rawBudgets = !db
          ? memoryStore.budgets.filter(
              b => b.userId === ctx.user.id && b.month === month
            )
          : await db
              .select()
              .from(budgets)
              .where(
                and(eq(budgets.userId, ctx.user.id), eq(budgets.month, month))
              );
        const monthStart = new Date(`${month}-01`);
        const monthEnd = new Date(`${month}-31T23:59:59`);
        const rawTransactions = !db
          ? memoryStore.transactions.filter(
              t =>
                t.userId === ctx.user.id &&
                t.type === "EXPENSE" &&
                new Date(t.occurredAt) >= monthStart &&
                new Date(t.occurredAt) <= monthEnd
            )
          : await db
              .select()
              .from(transactions)
              .where(
                and(
                  eq(transactions.userId, ctx.user.id),
                  eq(transactions.type, "EXPENSE"),
                  gte(transactions.occurredAt, monthStart),
                  lte(transactions.occurredAt, monthEnd)
                )
              );
        const budgetRows = rawBudgets
          .filter(b =>
            currency === BASE_CURRENCY
              ? convertToBaseCurrency(Number(b.amount), b.currency, usdToSypRate, customRates) !== null
              : b.currency === currency
          )
          .map(b => {
            const amount =
              currency === BASE_CURRENCY
                ? (convertToBaseCurrency(
                    Number(b.amount),
                    b.currency,
                    usdToSypRate,
                    customRates
                  ) ?? 0)
                : Number(b.amount);
            const spent = rawTransactions
              .filter(
                r =>
                  r.type === "EXPENSE" &&
                  (b.currency === BASE_CURRENCY || r.currency === b.currency) &&
                  (b.categoryId == null || r.categoryId === b.categoryId)
              )
              .reduce(
                (sum: number, r) =>
                  sum +
                  (currency === BASE_CURRENCY
                    ? (convertToBaseCurrency(
                        Number(r.amount),
                        r.currency,
                        usdToSypRate,
                        customRates
                      ) ?? 0)
                    : Number(r.amount)),
                0
              );
            return { ...b, amount, spent };
          });
        const goalRows = !db
          ? memoryStore.financialGoals.filter(
              g =>
                g.userId === ctx.user.id &&
                (currency === BASE_CURRENCY || g.currency === currency)
            )
          : await db
              .select()
              .from(financialGoals)
              .where(
                and(
                  eq(financialGoals.userId, ctx.user.id),
                  eq(financialGoals.currency, currency)
                )
              );
        const recurringRows = !db
          ? memoryStore.recurringTransactions.filter(
              r =>
                r.userId === ctx.user.id &&
                r.active &&
                (currency === BASE_CURRENCY || r.currency === currency)
            )
          : await db
              .select()
              .from(recurringTransactions)
              .where(
                and(
                  eq(recurringTransactions.userId, ctx.user.id),
                  eq(recurringTransactions.active, true),
                  eq(recurringTransactions.currency, currency)
                )
              );
        const alerts = [];
        for (const b of budgetRows) {
          if (b.amount > 0) {
            const ratio = b.spent / b.amount;
            if (ratio >= 0.8)
              alerts.push({
                type: ratio >= 1 ? "budget_exceeded" : "budget_warning",
                message: b.name,
                ratio,
              });
          }
        }
        for (const g of goalRows)
          if (Number(g.currentAmount) >= Number(g.targetAmount))
            alerts.push({ type: "goal_reached", message: g.name });
        for (const r of recurringRows)
          if (new Date(r.nextDate).getTime() - Date.now() < 3 * 86400000)
            alerts.push({
              type: "recurring_due",
              message: r.note ?? "Recurring transaction",
              nextDate: r.nextDate,
            });
        return alerts;
      }),
  }),
  budgets: router({
    list: protectedProcedure
      .input(
        z
          .object({
            month: z.string().regex(/^\d{4}-\d{2}$/),
            currency: currencySchema,
          })
          .optional()
      )
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const month = input?.month ?? new Date().toISOString().slice(0, 7);
        const currency = input?.currency ?? BASE_CURRENCY;
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        const monthStart = new Date(`${month}-01`);
        const monthEnd = new Date(`${month}-31T23:59:59`);
        const rawData = !db
          ? memoryStore.budgets.filter(
              b => b.userId === ctx.user.id && b.month === month
            )
          : await db
              .select()
              .from(budgets)
              .where(
                and(eq(budgets.userId, ctx.user.id), eq(budgets.month, month))
              );
        const rawTransactions = !db
          ? memoryStore.transactions.filter(
              t =>
                t.userId === ctx.user.id &&
                t.type === "EXPENSE" &&
                new Date(t.occurredAt) >= monthStart &&
                new Date(t.occurredAt) <= monthEnd
            )
          : await db
              .select()
              .from(transactions)
              .where(
                and(
                  eq(transactions.userId, ctx.user.id),
                  eq(transactions.type, "EXPENSE"),
                  gte(transactions.occurredAt, monthStart),
                  lte(transactions.occurredAt, monthEnd)
                )
              );
        const data =
          currency === BASE_CURRENCY
            ? rawData
                .filter(
                  b =>
                    convertToBaseCurrency(
                      Number(b.amount),
                      b.currency,
                      usdToSypRate,
                      customRates
                    ) !== null
                )
                .map(b => {
                  const convertedBudget =
                    convertToBaseCurrency(
                      Number(b.amount),
                      b.currency,
                      usdToSypRate,
                      customRates
                    ) ?? 0;
                  const spent = rawTransactions
                    .filter(
                      r =>
                        r.type === "EXPENSE" &&
                        (b.currency === BASE_CURRENCY ||
                          r.currency === b.currency) &&
                        convertToBaseCurrency(
                          Number(r.amount),
                          r.currency,
                          usdToSypRate,
                          customRates
                        ) !== null &&
                        (b.categoryId == null || r.categoryId === b.categoryId)
                    )
                    .reduce(
                      (sum, r) =>
                        sum +
                        (convertToBaseCurrency(
                          Number(r.amount),
                          r.currency,
                          usdToSypRate,
                          customRates
                        ) ?? 0),
                      0
                    );
                  return {
                    ...b,
                    originalAmount: b.amount,
                    originalCurrency: b.currency,
                    amount: convertedBudget.toFixed(2),
                    currency: BASE_CURRENCY,
                    spent,
                    remaining: convertedBudget - spent,
                  };
                })
            : rawData
                .filter(b => b.currency === currency)
                .map(b => {
                  const spent = rawTransactions
                    .filter(
                      r =>
                        (b.categoryId == null ||
                          r.categoryId === b.categoryId) &&
                        r.currency === currency
                    )
                    .reduce((sum, r) => sum + Number(r.amount), 0);
                  return {
                    ...b,
                    spent,
                    remaining: Number(b.amount) - spent,
                  };
                });
        return data;
      }),
    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          amount: z.coerce.number().positive(),
          currency: currencySchema,
          month: z.string().regex(/^\d{4}-\d{2}$/),
          categoryId: z.number().int().positive().nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const row = memoryStore.createBudget(ctx.user.id, input);
          return { id: row.id };
        }
        const [row] = await db
          .insert(budgets)
          .values({
            ...input,
            amount: String(input.amount),
            userId: ctx.user.id,
            categoryId: input.categoryId ?? null,
          })
          .$returningId();
        return { id: row.id };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1).optional(),
          amount: z.coerce.number().positive().optional(),
          currency: currencySchema.optional(),
          month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
          categoryId: z.number().int().positive().nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const { id, ...rest } = input;
          memoryStore.updateBudget(ctx.user.id, id, rest);
          return { success: true };
        }
        const patch: Record<string, any> = {};
        if (input.name !== undefined) patch.name = input.name;
        if (input.amount !== undefined) patch.amount = String(input.amount);
        if (input.currency !== undefined) patch.currency = input.currency;
        if (input.month !== undefined) patch.month = input.month;
        if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
        await db
          .update(budgets)
          .set(patch)
          .where(
            and(eq(budgets.id, input.id), eq(budgets.userId, ctx.user.id))
          );
        return { success: true };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.removeBudget(ctx.user.id, input.id);
          return { success: true };
        }
        await db
          .delete(budgets)
          .where(
            and(eq(budgets.id, input.id), eq(budgets.userId, ctx.user.id))
          );
        return { success: true };
      }),
  }),
  goals: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDbOrMemory(ctx.user.id);
      if (!db) {
        return memoryStore.financialGoals
          .filter(g => g.userId === ctx.user.id)
          .sort((a, b) => {
            const ta = a.deadline ? new Date(a.deadline).getTime() : Infinity;
            const tb = b.deadline ? new Date(b.deadline).getTime() : Infinity;
            return ta - tb;
          });
      }
      return db
        .select()
        .from(financialGoals)
        .where(eq(financialGoals.userId, ctx.user.id))
        .orderBy(asc(financialGoals.deadline));
    }),
    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1).max(120),
          targetAmount: z.coerce.number().positive(),
          currentAmount: z.coerce.number().min(0).default(0),
          currency: currencySchema,
          deadline: z.coerce.date().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const row = memoryStore.createGoal(ctx.user.id, input);
          return { id: row.id };
        }
        const [row] = await db
          .insert(financialGoals)
          .values({
            ...input,
            targetAmount: String(input.targetAmount),
            currentAmount: String(input.currentAmount),
            userId: ctx.user.id,
            deadline: input.deadline ?? null,
          })
          .$returningId();
        return { id: row.id };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1).max(120).optional(),
          targetAmount: z.coerce.number().positive().optional(),
          currentAmount: z.coerce.number().min(0).optional(),
          currency: currencySchema.optional(),
          deadline: z.coerce.date().nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const { id, ...rest } = input;
          memoryStore.updateGoal(ctx.user.id, id, rest);
          return { success: true };
        }
        const patch: Record<string, any> = {};
        if (input.name !== undefined) patch.name = input.name;
        if (input.targetAmount !== undefined)
          patch.targetAmount = String(input.targetAmount);
        if (input.currentAmount !== undefined)
          patch.currentAmount = String(input.currentAmount);
        if (input.currency !== undefined) patch.currency = input.currency;
        if (input.deadline !== undefined) patch.deadline = input.deadline;
        await db
          .update(financialGoals)
          .set(patch)
          .where(
            and(
              eq(financialGoals.id, input.id),
              eq(financialGoals.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.removeGoal(ctx.user.id, input.id);
          return { success: true };
        }
        await db
          .delete(financialGoals)
          .where(
            and(
              eq(financialGoals.id, input.id),
              eq(financialGoals.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
  }),
  recurring: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDbOrMemory(ctx.user.id);
      if (!db) {
        return memoryStore.recurringTransactions
          .filter(r => r.userId === ctx.user.id)
          .sort((a, b) => {
            if (a.active !== b.active) return a.active ? -1 : 1;
            return (
              new Date(a.nextDate).getTime() - new Date(b.nextDate).getTime()
            );
          });
      }
      return db
        .select()
        .from(recurringTransactions)
        .where(eq(recurringTransactions.userId, ctx.user.id))
        .orderBy(asc(recurringTransactions.nextDate));
    }),
    create: protectedProcedure
      .input(
        z.object({
          amount: z.coerce.number().positive(),
          currency: currencySchema,
          type: typeSchema,
          frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]),
          nextDate: z.coerce.date(),
          categoryId: z.number().int().positive().nullable().optional(),
          paymentMethodId: z.number().int().positive().nullable().optional(),
          note: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const row = memoryStore.createRecurring(ctx.user.id, input);
          return { id: row.id };
        }
        const [row] = await db
          .insert(recurringTransactions)
          .values({
            ...input,
            amount: String(input.amount),
            userId: ctx.user.id,
            categoryId: input.categoryId ?? null,
            paymentMethodId: input.paymentMethodId ?? null,
          })
          .$returningId();
        return { id: row.id };
      }),
    toggle: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), active: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.toggleRecurring(ctx.user.id, input.id, input.active);
          return { success: true };
        }
        await db
          .update(recurringTransactions)
          .set({ active: input.active })
          .where(
            and(
              eq(recurringTransactions.id, input.id),
              eq(recurringTransactions.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
    executeNow: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          const tx = memoryStore.executeRecurring(ctx.user.id, input.id);
          return { success: Boolean(tx), transactionId: tx?.id ?? null };
        }
        return { success: false, transactionId: null };
      }),
    remove: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.removeRecurring(ctx.user.id, input.id);
          return { success: true };
        }
        await db
          .delete(recurringTransactions)
          .where(
            and(
              eq(recurringTransactions.id, input.id),
              eq(recurringTransactions.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
  }),
  settings: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDbOrMemory(ctx.user.id);
      if (!db) {
        const row = memoryStore.userSettings.find(
          s => s.userId === ctx.user.id
        );
        return {
          ...row,
          language: row?.language ?? "ar",
          theme: row?.theme ?? "light",
          defaultCurrency: row?.defaultCurrency ?? BASE_CURRENCY,
          usdToSypRate: Number(
            row?.usdToSypRate ?? DEFAULT_USD_TO_SYP_RATE
          ),
          eurToSypRate: Number(
            row?.eurToSypRate ?? DEFAULT_EXCHANGE_RATES.EUR
          ),
          gbpToSypRate: Number(
            row?.gbpToSypRate ?? DEFAULT_EXCHANGE_RATES.GBP
          ),
          tryToSypRate: Number(
            row?.tryToSypRate ?? DEFAULT_EXCHANGE_RATES.TRY
          ),
        };
      }
      const [row] = await db
        .select()
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.user.id))
        .limit(1);
      return {
        ...row,
        defaultCurrency: row?.defaultCurrency ?? BASE_CURRENCY,
        usdToSypRate: Number(row?.usdToSypRate ?? DEFAULT_USD_TO_SYP_RATE),
        eurToSypRate: DEFAULT_EXCHANGE_RATES.EUR,
        gbpToSypRate: DEFAULT_EXCHANGE_RATES.GBP,
        tryToSypRate: DEFAULT_EXCHANGE_RATES.TRY,
      };
    }),
    update: protectedProcedure
      .input(
        z.object({
          language: z.enum(["ar", "en"]),
          theme: z.enum(["light", "dark"]),
          defaultCurrency: currencySchema,
          usdToSypRate: z.coerce.number().positive().max(1_000_000),
          eurToSypRate: z.coerce.number().positive().max(1_000_000).optional(),
          gbpToSypRate: z.coerce.number().positive().max(1_000_000).optional(),
          tryToSypRate: z.coerce.number().positive().max(1_000_000).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        if (!db) {
          memoryStore.updateSettings(ctx.user.id, input);
          return { success: true };
        }
        await db
          .update(userSettings)
          .set({
            language: input.language,
            theme: input.theme,
            defaultCurrency: input.defaultCurrency,
            usdToSypRate: String(input.usdToSypRate),
          })
          .where(eq(userSettings.userId, ctx.user.id));
        return { success: true };
      }),
  }),
  export: router({
    csv: protectedProcedure
      .input(z.object({ currency: currencySchema.optional() }).optional())
      .query(async ({ ctx, input }) => {
        const db = await getDbOrMemory(ctx.user.id);
        const selected = input?.currency ?? BASE_CURRENCY;
        const rawRows = (await getAllUserTransactions(db, ctx.user.id))
          .slice()
          .sort(
            (a, b) =>
              new Date(b.occurredAt).getTime() -
              new Date(a.occurredAt).getTime()
          );
        const { usdToSypRate, customRates } = await settingsFor(db, ctx.user.id);
        const rows =
          selected === BASE_CURRENCY
            ? rawRows.map(row => asBaseRow(row, usdToSypRate, customRates))
            : rawRows.filter(row => row.currency === selected);
        const header =
          "id,type,amount,currency,originalAmount,originalCurrency,occurredAt,note,tags";
        const body = rows.map(r =>
          [
            r.id,
            r.type,
            r.amount,
            r.currency,
            r.originalAmount ?? r.amount,
            r.originalCurrency ?? r.currency,
            new Date(r.occurredAt).toISOString(),
            JSON.stringify(r.note ?? ""),
            JSON.stringify(r.tags ?? ""),
          ].join(",")
        );
        return [header, ...body].join("\n");
      }),
    json: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDbOrMemory(ctx.user.id);
      return (await getAllUserTransactions(db, ctx.user.id))
        .slice()
        .sort(
          (a, b) =>
            new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
        );
    }),
  }),
});

export type AppRouter = typeof appRouter;
