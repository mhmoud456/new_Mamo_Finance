import fs from "node:fs";
import path from "node:path";
import type {
  User,
  InsertUser,
  Category,
  Budget,
  FinancialGoal,
  RecurringTransaction,
  Transaction,
} from "../drizzle/schema";
import { DEFAULT_EXCHANGE_RATES } from "./currency";

export interface MemoryPaymentMethod {
  id: number;
  userId: number;
  name: string;
  createdAt: Date;
}

export interface MemoryUserSettings {
  id: number;
  userId: number;
  language: string;
  theme: string;
  defaultCurrency: string;
  usdToSypRate: string;
  eurToSypRate?: string;
  gbpToSypRate?: string;
  tryToSypRate?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "mamo-db.json");

function advanceRecurringDate(date: Date, frequency: string): Date {
  const next = new Date(date);
  if (frequency === "WEEKLY") {
    next.setDate(next.getDate() + 7);
  } else if (frequency === "YEARLY") {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

class MemoryStore {
  private nextIds = {
    user: 1,
    category: 1,
    paymentMethod: 1,
    transaction: 1,
    budget: 1,
    goal: 1,
    recurring: 1,
    settings: 1,
  };

  users: User[] = [];
  categories: Category[] = [];
  paymentMethods: MemoryPaymentMethod[] = [];
  transactions: Transaction[] = [];
  budgets: Budget[] = [];
  financialGoals: FinancialGoal[] = [];
  recurringTransactions: RecurringTransaction[] = [];
  userSettings: MemoryUserSettings[] = [];
  private seededUsers = new Set<number>();

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
    try {
      if (!fs.existsSync(DATA_FILE)) return;
      const raw = fs.readFileSync(DATA_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed.nextIds) this.nextIds = parsed.nextIds;
      if (Array.isArray(parsed.users)) {
        this.users = parsed.users.map((u: any) => ({
          ...u,
          createdAt: new Date(u.createdAt),
          updatedAt: new Date(u.updatedAt),
          lastSignedIn: new Date(u.lastSignedIn),
        }));
      }
      if (Array.isArray(parsed.categories)) {
        this.categories = parsed.categories.map((c: any) => ({
          ...c,
          createdAt: new Date(c.createdAt),
        }));
      }
      if (Array.isArray(parsed.paymentMethods)) {
        this.paymentMethods = parsed.paymentMethods.map((p: any) => ({
          ...p,
          createdAt: new Date(p.createdAt),
        }));
      }
      if (Array.isArray(parsed.transactions)) {
        this.transactions = parsed.transactions.map((t: any) => ({
          ...t,
          occurredAt: new Date(t.occurredAt),
          createdAt: new Date(t.createdAt),
          updatedAt: new Date(t.updatedAt),
        }));
      }
      if (Array.isArray(parsed.budgets)) {
        this.budgets = parsed.budgets.map((b: any) => ({
          ...b,
          createdAt: new Date(b.createdAt),
        }));
      }
      if (Array.isArray(parsed.financialGoals)) {
        this.financialGoals = parsed.financialGoals.map((g: any) => ({
          ...g,
          deadline: g.deadline ? new Date(g.deadline) : null,
          createdAt: new Date(g.createdAt),
          updatedAt: new Date(g.updatedAt),
        }));
      }
      if (Array.isArray(parsed.recurringTransactions)) {
        this.recurringTransactions = parsed.recurringTransactions.map(
          (r: any) => ({
            ...r,
            nextDate: new Date(r.nextDate),
            createdAt: new Date(r.createdAt),
          })
        );
      }
      if (Array.isArray(parsed.userSettings)) {
        this.userSettings = parsed.userSettings.map((s: any) => ({
          ...s,
          eurToSypRate: s.eurToSypRate ?? String(DEFAULT_EXCHANGE_RATES.EUR),
          gbpToSypRate: s.gbpToSypRate ?? String(DEFAULT_EXCHANGE_RATES.GBP),
          tryToSypRate: s.tryToSypRate ?? String(DEFAULT_EXCHANGE_RATES.TRY),
          createdAt: new Date(s.createdAt),
          updatedAt: new Date(s.updatedAt),
        }));
      }
      if (Array.isArray(parsed.seededUsers)) {
        this.seededUsers = new Set(parsed.seededUsers);
      }
    } catch (err) {
      console.warn("[MemoryStore] Could not load persisted data:", err);
    }
  }

  private saveToDisk() {
    if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const payload = {
        nextIds: this.nextIds,
        users: this.users,
        categories: this.categories,
        paymentMethods: this.paymentMethods,
        transactions: this.transactions,
        budgets: this.budgets,
        financialGoals: this.financialGoals,
        recurringTransactions: this.recurringTransactions,
        userSettings: this.userSettings,
        seededUsers: Array.from(this.seededUsers),
      };
      fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
    } catch (err) {
      console.warn("[MemoryStore] Could not persist data:", err);
    }
  }

  upsertUser(input: InsertUser): User {
    const existing = this.users.find(u => u.openId === input.openId);
    const now = new Date();
    if (existing) {
      if (input.name !== undefined) existing.name = input.name ?? null;
      if (input.email !== undefined) existing.email = input.email ?? null;
      if (input.loginMethod !== undefined)
        existing.loginMethod = input.loginMethod ?? null;
      if (input.role !== undefined) existing.role = input.role;
      existing.lastSignedIn = input.lastSignedIn ?? now;
      existing.updatedAt = now;
      this.ensureUserDefaults(existing.id);
      this.saveToDisk();
      return existing;
    }

    const user: User = {
      id: this.nextIds.user++,
      openId: input.openId,
      name: input.name ?? "مستخدم صرفتي",
      email: input.email ?? null,
      loginMethod: input.loginMethod ?? "local",
      role: input.role ?? "user",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: input.lastSignedIn ?? now,
    };
    this.users.push(user);
    this.ensureUserDefaults(user.id);
    this.saveToDisk();
    return user;
  }

  getUserByOpenId(openId: string): User | undefined {
    return this.users.find(u => u.openId === openId);
  }

  ensureUserDefaults(userId: number) {
    if (this.seededUsers.has(userId)) return;
    this.seededUsers.add(userId);
    const now = new Date();

    const hasCategories = this.categories.some(c => c.userId === userId);
    if (!hasCategories) {
      const expenseDefaults = [
        { name: "Food & Restaurants", color: "#0f766e" },
        { name: "Transportation", color: "#2563eb" },
        { name: "Shopping", color: "#7c3aed" },
        { name: "Bills & Utilities", color: "#f59e0b" },
        { name: "Health", color: "#e11d48" },
        { name: "Education", color: "#0891b2" },
        { name: "Entertainment", color: "#db2777" },
        { name: "Subscriptions", color: "#4f46e5" },
        { name: "Home", color: "#059669" },
        { name: "Travel", color: "#0284c7" },
        { name: "Personal Care", color: "#9333ea" },
        { name: "Gifts", color: "#ea580c" },
        { name: "Other", color: "#64748b" },
      ];
      const incomeDefaults = [
        { name: "Salary", color: "#16a34a" },
        { name: "Freelance", color: "#0d9488" },
        { name: "Business", color: "#2563eb" },
        { name: "Gift", color: "#f59e0b" },
        { name: "Investment", color: "#7c3aed" },
        { name: "Other", color: "#64748b" },
      ];

      for (const item of expenseDefaults) {
        this.categories.push({
          id: this.nextIds.category++,
          userId,
          name: item.name,
          type: "EXPENSE",
          color: item.color,
          icon: null,
          createdAt: now,
        });
      }
      for (const item of incomeDefaults) {
        this.categories.push({
          id: this.nextIds.category++,
          userId,
          name: item.name,
          type: "INCOME",
          color: item.color,
          icon: null,
          createdAt: now,
        });
      }
    }

    const hasPayments = this.paymentMethods.some(p => p.userId === userId);
    if (!hasPayments) {
      const paymentDefaults = [
        "Cash",
        "Bank Account",
        "Debit Card",
        "Credit Card",
        "Digital Wallet",
        "Other",
      ];
      for (const name of paymentDefaults) {
        this.paymentMethods.push({
          id: this.nextIds.paymentMethod++,
          userId,
          name,
          createdAt: now,
        });
      }
    }

    const hasSettings = this.userSettings.some(s => s.userId === userId);
    if (!hasSettings) {
      this.userSettings.push({
        id: this.nextIds.settings++,
        userId,
        language: "ar",
        theme: "light",
        defaultCurrency: "SYP",
        usdToSypRate: String(DEFAULT_EXCHANGE_RATES.USD),
        eurToSypRate: String(DEFAULT_EXCHANGE_RATES.EUR),
        gbpToSypRate: String(DEFAULT_EXCHANGE_RATES.GBP),
        tryToSypRate: String(DEFAULT_EXCHANGE_RATES.TRY),
        createdAt: now,
        updatedAt: now,
      });
    }

    const hasTransactions = this.transactions.some(t => t.userId === userId);
    if (!hasTransactions) {
      const userCats = this.categories.filter(c => c.userId === userId);
      const salaryCat =
        userCats.find(c => c.name === "Salary" && c.type === "INCOME")?.id ??
        null;
      const foodCat =
        userCats.find(
          c => c.name === "Food & Restaurants" && c.type === "EXPENSE"
        )?.id ?? null;
      const billsCat =
        userCats.find(
          c => c.name === "Bills & Utilities" && c.type === "EXPENSE"
        )?.id ?? null;
      const transportCat =
        userCats.find(
          c => c.name === "Transportation" && c.type === "EXPENSE"
        )?.id ?? null;
      const cashId =
        this.paymentMethods.find(p => p.userId === userId)?.id ?? null;

      const monthStart = new Date(now.getFullYear(), now.getMonth(), 2);
      const twoDaysAgo = new Date(now.getTime() - 2 * 86400000);
      const yesterday = new Date(now.getTime() - 86400000);

      this.transactions.push(
        {
          id: this.nextIds.transaction++,
          userId,
          categoryId: salaryCat,
          paymentMethodId: cashId,
          amount: "850.00",
          currency: "USD",
          type: "INCOME",
          occurredAt: monthStart,
          note: "الراتب الشهري",
          tags: "دخل,راتب",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: this.nextIds.transaction++,
          userId,
          categoryId: billsCat,
          paymentMethodId: cashId,
          amount: "6500.00",
          currency: "SYP",
          type: "EXPENSE",
          occurredAt: twoDaysAgo,
          note: "فاتورة الإنترنت والكهرباء",
          tags: "فواتير",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: this.nextIds.transaction++,
          userId,
          categoryId: foodCat,
          paymentMethodId: cashId,
          amount: "4200.00",
          currency: "SYP",
          type: "EXPENSE",
          occurredAt: yesterday,
          note: "مشتريات المنزل والقهوة",
          tags: "طعام",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: this.nextIds.transaction++,
          userId,
          categoryId: transportCat,
          paymentMethodId: cashId,
          amount: "1800.00",
          currency: "SYP",
          type: "EXPENSE",
          occurredAt: now,
          note: "مواصلات وتنقلات",
          tags: "مواصلات",
          createdAt: now,
          updatedAt: now,
        }
      );

      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      this.budgets.push({
        id: this.nextIds.budget++,
        userId,
        categoryId: foodCat,
        name: "ميزانية الطعام والمطاعم",
        amount: "25000.00",
        currency: "SYP",
        month: currentMonth,
        createdAt: now,
      });

      this.financialGoals.push({
        id: this.nextIds.goal++,
        userId,
        name: "صندوق الطوارئ",
        targetAmount: "100000.00",
        currentAmount: "45000.00",
        currency: "SYP",
        deadline: new Date(now.getFullYear(), now.getMonth() + 6, 1),
        createdAt: now,
        updatedAt: now,
      });

      this.recurringTransactions.push({
        id: this.nextIds.recurring++,
        userId,
        categoryId: billsCat,
        paymentMethodId: cashId,
        amount: "3500.00",
        currency: "SYP",
        type: "EXPENSE",
        frequency: "MONTHLY",
        nextDate: new Date(now.getFullYear(), now.getMonth() + 1, 1),
        note: "اشتراك الإنترنت الشهري",
        active: true,
        createdAt: now,
      });
    }

    this.saveToDisk();
  }

  createCategory(
    userId: number,
    data: { name: string; type: "INCOME" | "EXPENSE"; color?: string }
  ) {
    const row: Category = {
      id: this.nextIds.category++,
      userId,
      name: data.name,
      type: data.type,
      color: data.color ?? "#0ea5e9",
      icon: null,
      createdAt: new Date(),
    };
    this.categories.push(row);
    this.saveToDisk();
    return row;
  }

  removeCategory(userId: number, id: number) {
    this.categories = this.categories.filter(
      c => !(c.id === id && c.userId === userId)
    );
    for (const tx of this.transactions) {
      if (tx.userId === userId && tx.categoryId === id) {
        tx.categoryId = null;
      }
    }
    for (const b of this.budgets) {
      if (b.userId === userId && b.categoryId === id) {
        b.categoryId = null;
      }
    }
    this.saveToDisk();
  }

  createTransaction(
    userId: number,
    data: {
      amount: number;
      currency: string;
      type: "INCOME" | "EXPENSE";
      categoryId?: number | null;
      paymentMethodId?: number | null;
      occurredAt: Date;
      note?: string;
      tags?: string;
    }
  ) {
    const now = new Date();
    const row: Transaction = {
      id: this.nextIds.transaction++,
      userId,
      categoryId: data.categoryId ?? null,
      paymentMethodId: data.paymentMethodId ?? null,
      amount: String(data.amount),
      currency: data.currency,
      type: data.type,
      occurredAt: new Date(data.occurredAt),
      note: data.note ?? null,
      tags: data.tags ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.transactions.push(row);
    this.saveToDisk();
    return row;
  }

  updateTransaction(
    userId: number,
    id: number,
    data: {
      amount: number;
      currency: string;
      type: "INCOME" | "EXPENSE";
      categoryId?: number | null;
      paymentMethodId?: number | null;
      occurredAt: Date;
      note?: string;
      tags?: string;
    }
  ) {
    const row = this.transactions.find(t => t.id === id && t.userId === userId);
    if (!row) return;
    row.amount = String(data.amount);
    row.currency = data.currency;
    row.type = data.type;
    row.categoryId = data.categoryId ?? null;
    row.paymentMethodId = data.paymentMethodId ?? null;
    row.occurredAt = new Date(data.occurredAt);
    row.note = data.note ?? null;
    row.tags = data.tags ?? null;
    row.updatedAt = new Date();
    this.saveToDisk();
  }

  removeTransaction(userId: number, id: number) {
    this.transactions = this.transactions.filter(
      t => !(t.id === id && t.userId === userId)
    );
    this.saveToDisk();
  }

  createBudget(
    userId: number,
    data: {
      name: string;
      amount: number;
      currency: string;
      month: string;
      categoryId?: number | null;
    }
  ) {
    const row: Budget = {
      id: this.nextIds.budget++,
      userId,
      categoryId: data.categoryId ?? null,
      name: data.name,
      amount: String(data.amount),
      currency: data.currency,
      month: data.month,
      createdAt: new Date(),
    };
    this.budgets.push(row);
    this.saveToDisk();
    return row;
  }

  updateBudget(
    userId: number,
    id: number,
    data: {
      name?: string;
      amount?: number;
      currency?: string;
      month?: string;
      categoryId?: number | null;
    }
  ) {
    const row = this.budgets.find(b => b.id === id && b.userId === userId);
    if (!row) return;
    if (data.name !== undefined) row.name = data.name;
    if (data.amount !== undefined) row.amount = String(data.amount);
    if (data.currency !== undefined) row.currency = data.currency;
    if (data.month !== undefined) row.month = data.month;
    if (data.categoryId !== undefined) row.categoryId = data.categoryId;
    this.saveToDisk();
  }

  removeBudget(userId: number, id: number) {
    this.budgets = this.budgets.filter(
      b => !(b.id === id && b.userId === userId)
    );
    this.saveToDisk();
  }

  createGoal(
    userId: number,
    data: {
      name: string;
      targetAmount: number;
      currentAmount: number;
      currency: string;
      deadline?: Date;
    }
  ) {
    const now = new Date();
    const row: FinancialGoal = {
      id: this.nextIds.goal++,
      userId,
      name: data.name,
      targetAmount: String(data.targetAmount),
      currentAmount: String(data.currentAmount),
      currency: data.currency,
      deadline: data.deadline ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.financialGoals.push(row);
    this.saveToDisk();
    return row;
  }

  updateGoal(
    userId: number,
    id: number,
    input:
      | number
      | {
          name?: string;
          targetAmount?: number;
          currentAmount?: number;
          currency?: string;
          deadline?: Date | null;
        }
  ) {
    const row = this.financialGoals.find(
      g => g.id === id && g.userId === userId
    );
    if (!row) return;
    if (typeof input === "number") {
      row.currentAmount = String(input);
    } else {
      if (input.name !== undefined) row.name = input.name;
      if (input.targetAmount !== undefined)
        row.targetAmount = String(input.targetAmount);
      if (input.currentAmount !== undefined)
        row.currentAmount = String(input.currentAmount);
      if (input.currency !== undefined) row.currency = input.currency;
      if (input.deadline !== undefined) row.deadline = input.deadline;
    }
    row.updatedAt = new Date();
    this.saveToDisk();
  }

  removeGoal(userId: number, id: number) {
    this.financialGoals = this.financialGoals.filter(
      g => !(g.id === id && g.userId === userId)
    );
    this.saveToDisk();
  }

  createRecurring(
    userId: number,
    data: {
      amount: number;
      currency: string;
      type: "INCOME" | "EXPENSE";
      frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
      nextDate: Date;
      categoryId?: number | null;
      paymentMethodId?: number | null;
      note?: string;
    }
  ) {
    const row: RecurringTransaction = {
      id: this.nextIds.recurring++,
      userId,
      categoryId: data.categoryId ?? null,
      paymentMethodId: data.paymentMethodId ?? null,
      amount: String(data.amount),
      currency: data.currency,
      type: data.type,
      frequency: data.frequency,
      nextDate: new Date(data.nextDate),
      note: data.note ?? null,
      active: true,
      createdAt: new Date(),
    };
    this.recurringTransactions.push(row);
    this.saveToDisk();
    return row;
  }

  toggleRecurring(userId: number, id: number, active: boolean) {
    const row = this.recurringTransactions.find(
      r => r.id === id && r.userId === userId
    );
    if (!row) return;
    row.active = active;
    this.saveToDisk();
  }

  removeRecurring(userId: number, id: number) {
    this.recurringTransactions = this.recurringTransactions.filter(
      r => !(r.id === id && r.userId === userId)
    );
    this.saveToDisk();
  }

  executeRecurring(userId: number, id: number) {
    const row = this.recurringTransactions.find(
      r => r.id === id && r.userId === userId
    );
    if (!row) return null;
    const now = new Date();
    const tx = this.createTransaction(userId, {
      amount: Number(row.amount),
      currency: row.currency,
      type: row.type,
      categoryId: row.categoryId,
      paymentMethodId: row.paymentMethodId,
      occurredAt: now,
      note: row.note ?? undefined,
      tags: "متكررة",
    });
    const baseNext = new Date(row.nextDate) < now ? now : new Date(row.nextDate);
    row.nextDate = advanceRecurringDate(baseNext, row.frequency);
    this.saveToDisk();
    return tx;
  }

  processDueRecurring(userId: number): number {
    const now = new Date();
    let count = 0;
    for (const r of this.recurringTransactions) {
      if (r.userId !== userId || !r.active) continue;
      let guard = 0;
      while (new Date(r.nextDate) <= now && guard < 12) {
        this.createTransaction(userId, {
          amount: Number(r.amount),
          currency: r.currency,
          type: r.type,
          categoryId: r.categoryId,
          paymentMethodId: r.paymentMethodId,
          occurredAt: new Date(r.nextDate),
          note: r.note ?? undefined,
          tags: "تلقائي",
        });
        r.nextDate = advanceRecurringDate(new Date(r.nextDate), r.frequency);
        count++;
        guard++;
      }
    }
    if (count > 0) this.saveToDisk();
    return count;
  }

  updateSettings(
    userId: number,
    data: {
      language: string;
      theme: string;
      defaultCurrency: string;
      usdToSypRate: number;
      eurToSypRate?: number;
      gbpToSypRate?: number;
      tryToSypRate?: number;
    }
  ) {
    this.ensureUserDefaults(userId);
    const row = this.userSettings.find(s => s.userId === userId);
    if (row) {
      row.language = data.language;
      row.theme = data.theme;
      row.defaultCurrency = data.defaultCurrency;
      row.usdToSypRate = String(data.usdToSypRate);
      if (data.eurToSypRate !== undefined) {
        row.eurToSypRate = String(data.eurToSypRate);
      }
      if (data.gbpToSypRate !== undefined) {
        row.gbpToSypRate = String(data.gbpToSypRate);
      }
      if (data.tryToSypRate !== undefined) {
        row.tryToSypRate = String(data.tryToSypRate);
      }
      row.updatedAt = new Date();
      this.saveToDisk();
    }
  }
}

export const memoryStore = new MemoryStore();
