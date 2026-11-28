import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  setDoc,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "./firebase";
import type { AuthUser } from "@/_core/hooks/useAuth";
import type { Currency } from "./format";

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  language: "ar" | "en";
  theme: "light" | "dark";
  defaultCurrency: Currency;
  usdToSypRate: number;
  eurToSypRate: number;
  gbpToSypRate: number;
  tryToSypRate: number;
  seeded: boolean;
}

export interface CategoryDoc {
  id: string;
  userId: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  color: string;
}

export interface PaymentMethodDoc {
  id: string;
  userId: string;
  name: string;
}

export interface TransactionDoc {
  id: string;
  userId: string;
  amount: number;
  currency: Currency;
  type: "INCOME" | "EXPENSE";
  categoryId: string | null;
  paymentMethodId: string | null;
  occurredAt: string;
  note: string;
  tags: string;
}

export interface BudgetDoc {
  id: string;
  userId: string;
  name: string;
  amount: number;
  currency: Currency;
  month: string;
  categoryId: string | null;
}

export interface GoalDoc {
  id: string;
  userId: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  deadline: string | null;
}

export interface RecurringDoc {
  id: string;
  userId: string;
  amount: number;
  currency: Currency;
  type: "INCOME" | "EXPENSE";
  frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
  nextDate: string;
  categoryId: string | null;
  paymentMethodId: string | null;
  note: string;
  active: boolean;
}

export interface ExchangeRates {
  usdToSypRate: number;
  eurToSypRate: number;
  gbpToSypRate: number;
  tryToSypRate: number;
}

export const DEFAULT_RATES: ExchangeRates = {
  usdToSypRate: 132,
  eurToSypRate: 142,
  gbpToSypRate: 168,
  tryToSypRate: 3.8,
};

const EXPENSE_DEFAULTS = [
  { key: "food", name: "Food & Restaurants", color: "#0f766e" },
  { key: "transport", name: "Transportation", color: "#2563eb" },
  { key: "shopping", name: "Shopping", color: "#7c3aed" },
  { key: "bills", name: "Bills & Utilities", color: "#f59e0b" },
  { key: "health", name: "Health", color: "#e11d48" },
  { key: "education", name: "Education", color: "#0891b2" },
  { key: "entertainment", name: "Entertainment", color: "#db2777" },
  { key: "subscriptions", name: "Subscriptions", color: "#4f46e5" },
  { key: "home", name: "Home", color: "#059669" },
  { key: "travel", name: "Travel", color: "#0284c7" },
  { key: "care", name: "Personal Care", color: "#9333ea" },
  { key: "gifts", name: "Gifts", color: "#ea580c" },
  { key: "other_exp", name: "Other", color: "#64748b" },
];

const INCOME_DEFAULTS = [
  { key: "salary", name: "Salary", color: "#16a34a" },
  { key: "freelance", name: "Freelance", color: "#0d9488" },
  { key: "business", name: "Business", color: "#2563eb" },
  { key: "gift", name: "Gift", color: "#f59e0b" },
  { key: "investment", name: "Investment", color: "#7c3aed" },
  { key: "other_inc", name: "Other", color: "#64748b" },
];

const PAYMENT_DEFAULTS = [
  { key: "cash", name: "Cash" },
  { key: "bank", name: "Bank Account" },
  { key: "debit", name: "Debit Card" },
  { key: "credit", name: "Credit Card" },
  { key: "wallet", name: "Digital Wallet" },
  { key: "other_pay", name: "Other" },
];

function sanitizeString(value: string | undefined | null, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
}

function sanitizePositive(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(num, 1_000_000_000);
}

export async function ensureUserInitialized(user: AuthUser) {
  const userRef = doc(db, "users", user.uid);
  try {
    try {
      const cachedSnap = await getDocFromCache(userRef);
      if (cachedSnap.exists()) return;
    } catch {
      // Cache miss on first boot or cleared storage — fall back to server check
    }
    const snap = await getDoc(userRef);
    if (snap.exists()) return;

    const batch = writeBatch(db);
    const displayName = sanitizeString(user.name, 120) || "مستخدم صرفتي";
    const email = sanitizeString(user.email, 320) || "user@mamo.app";

    batch.set(userRef, {
      uid: user.uid,
      displayName,
      photoURL: user.photoURL ? sanitizeString(user.photoURL, 500) : null,
      language: "ar",
      theme: "light",
      defaultCurrency: "SYP",
      ...DEFAULT_RATES,
      seeded: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, "users", user.uid, "private", "info"), {
      uid: user.uid,
      email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const item of EXPENSE_DEFAULTS) {
      batch.set(doc(db, "users", user.uid, "categories", `cat_${item.key}`), {
        userId: user.uid,
        name: item.name,
        type: "EXPENSE",
        color: item.color,
        createdAt: serverTimestamp(),
      });
    }

    for (const item of INCOME_DEFAULTS) {
      batch.set(doc(db, "users", user.uid, "categories", `cat_${item.key}`), {
        userId: user.uid,
        name: item.name,
        type: "INCOME",
        color: item.color,
        createdAt: serverTimestamp(),
      });
    }

    for (const item of PAYMENT_DEFAULTS) {
      batch.set(doc(db, "users", user.uid, "paymentMethods", `pm_${item.key}`), {
        userId: user.uid,
        name: item.name,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function seedSampleShowcaseData(
  uid: string,
  categories: CategoryDoc[],
  methods: PaymentMethodDoc[],
  lang: "ar" | "en"
) {
  const now = new Date();
  const salaryCat =
    categories.find(c => c.name === "Salary" && c.type === "INCOME")?.id ?? null;
  const foodCat =
    categories.find(c => c.name === "Food & Restaurants" && c.type === "EXPENSE")?.id ??
    null;
  const billsCat =
    categories.find(c => c.name === "Bills & Utilities" && c.type === "EXPENSE")?.id ??
    null;
  const transportCat =
    categories.find(c => c.name === "Transportation" && c.type === "EXPENSE")?.id ??
    null;
  const cashId = methods[0]?.id ?? null;

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 2).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 2 * 86400000).toISOString();
  const yesterday = new Date(now.getTime() - 86400000).toISOString();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  try {
    const batch = writeBatch(db);
    const txCol = collection(db, "users", uid, "transactions");

    const samples = [
      {
        amount: 850,
        currency: "USD",
        type: "INCOME",
        categoryId: salaryCat,
        paymentMethodId: cashId,
        occurredAt: monthStart,
        note: lang === "ar" ? "الراتب الشهري" : "Monthly Salary",
        tags: lang === "ar" ? "دخل,راتب" : "income,salary",
      },
      {
        amount: 6500,
        currency: "SYP",
        type: "EXPENSE",
        categoryId: billsCat,
        paymentMethodId: cashId,
        occurredAt: twoDaysAgo,
        note: lang === "ar" ? "فاتورة الإنترنت والكهرباء" : "Internet & Electricity",
        tags: lang === "ar" ? "فواتير" : "bills",
      },
      {
        amount: 4200,
        currency: "SYP",
        type: "EXPENSE",
        categoryId: foodCat,
        paymentMethodId: cashId,
        occurredAt: yesterday,
        note: lang === "ar" ? "مشتريات المنزل والقهوة" : "Groceries & Coffee",
        tags: lang === "ar" ? "طعام" : "food",
      },
      {
        amount: 1800,
        currency: "SYP",
        type: "EXPENSE",
        categoryId: transportCat,
        paymentMethodId: cashId,
        occurredAt: now.toISOString(),
        note: lang === "ar" ? "مواصلات وتنقلات" : "City Commute",
        tags: lang === "ar" ? "مواصلات" : "transport",
      },
    ];

    for (const s of samples) {
      batch.set(doc(txCol), {
        userId: uid,
        ...s,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(collection(db, "users", uid, "budgets")), {
      userId: uid,
      name: lang === "ar" ? "ميزانية الطعام والمطاعم" : "Food & Dining Budget",
      amount: 25000,
      currency: "SYP",
      month: currentMonth,
      categoryId: foodCat,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, "users", uid, "goals")), {
      userId: uid,
      name: lang === "ar" ? "صندوق الطوارئ" : "Emergency Fund",
      targetAmount: 100000,
      currentAmount: 45000,
      currency: "SYP",
      deadline: new Date(now.getFullYear(), now.getMonth() + 6, 1)
        .toISOString()
        .slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, "users", uid, "recurring")), {
      userId: uid,
      amount: 3500,
      currency: "SYP",
      type: "EXPENSE",
      frequency: "MONTHLY",
      nextDate: new Date(now.getFullYear(), now.getMonth() + 1, 1)
        .toISOString()
        .slice(0, 10),
      categoryId: billsCat,
      paymentMethodId: cashId,
      note: lang === "ar" ? "اشتراك الإنترنت الشهري" : "Monthly Internet Plan",
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/transactions`);
  }
}

export function subscribeUserFinance(
  uid: string,
  callbacks: {
    onProfile: (p: UserProfileDoc | null) => void;
    onCategories: (rows: CategoryDoc[]) => void;
    onMethods: (rows: PaymentMethodDoc[]) => void;
    onTransactions: (rows: TransactionDoc[]) => void;
    onBudgets: (rows: BudgetDoc[]) => void;
    onGoals: (rows: GoalDoc[]) => void;
    onRecurring: (rows: RecurringDoc[]) => void;
    onError: (err: Error) => void;
  }
) {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      doc(db, "users", uid),
      snap => {
        callbacks.onProfile(
          snap.exists() ? (snap.data() as UserProfileDoc) : null
        );
      },
      err => {
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch (wrapped) {
          callbacks.onError(wrapped as Error);
        }
      }
    )
  );

  const subWatch = <T>(
    colName: string,
    handler: (rows: T[]) => void
  ) => {
    const path = `users/${uid}/${colName}`;
    const q = query(collection(db, "users", uid, colName), where("userId", "==", uid));
    unsubs.push(
      onSnapshot(
        q,
        snap => {
          handler(
            snap.docs.map(d => ({ ...(d.data() as any), id: d.id }) as T)
          );
        },
        err => {
          try {
            handleFirestoreError(err, OperationType.LIST, path);
          } catch (wrapped) {
            callbacks.onError(wrapped as Error);
          }
        }
      )
    );
  };

  subWatch<CategoryDoc>("categories", rows =>
    callbacks.onCategories(rows.sort((a, b) => a.name.localeCompare(b.name)))
  );
  subWatch<PaymentMethodDoc>("paymentMethods", rows =>
    callbacks.onMethods(rows.sort((a, b) => a.name.localeCompare(b.name)))
  );
  subWatch<TransactionDoc>("transactions", rows =>
    callbacks.onTransactions(
      rows.sort(
        (a, b) =>
          new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
      )
    )
  );
  subWatch<BudgetDoc>("budgets", callbacks.onBudgets);
  subWatch<GoalDoc>("goals", rows =>
    callbacks.onGoals(
      rows.sort((a, b) => {
        const ta = a.deadline ? new Date(a.deadline).getTime() : Infinity;
        const tb = b.deadline ? new Date(b.deadline).getTime() : Infinity;
        return ta - tb;
      })
    )
  );
  subWatch<RecurringDoc>("recurring", rows =>
    callbacks.onRecurring(
      rows.sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return new Date(a.nextDate).getTime() - new Date(b.nextDate).getTime();
      })
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

// --- CRUD Operations ---

export async function saveUserSettings(
  uid: string,
  data: {
    displayName?: string;
    photoURL?: string | null;
    language: "ar" | "en";
    theme: "light" | "dark";
    defaultCurrency: Currency;
    usdToSypRate: number;
    eurToSypRate: number;
    gbpToSypRate: number;
    tryToSypRate: number;
  }
) {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, any> = {
      language: data.language,
      theme: data.theme,
      defaultCurrency: data.defaultCurrency,
      usdToSypRate: sanitizePositive(data.usdToSypRate),
      eurToSypRate: sanitizePositive(data.eurToSypRate),
      gbpToSypRate: sanitizePositive(data.gbpToSypRate),
      tryToSypRate: sanitizePositive(data.tryToSypRate),
      updatedAt: serverTimestamp(),
    };
    if (data.displayName !== undefined) {
      payload.displayName = sanitizeString(data.displayName, 120) || "مستخدم صرفتي";
    }
    if (data.photoURL !== undefined) {
      payload.photoURL = data.photoURL ? sanitizeString(data.photoURL, 500) : null;
    }
    await updateDoc(doc(db, "users", uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createCategoryDoc(
  uid: string,
  input: { name: string; type: "INCOME" | "EXPENSE"; color?: string }
) {
  const path = `users/${uid}/categories`;
  try {
    const ref = doc(collection(db, "users", uid, "categories"));
    await setDoc(ref, {
      userId: uid,
      name: sanitizeString(input.name, 120),
      type: input.type,
      color: sanitizeString(input.color || "#0f766e", 20) || "#0f766e",
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function commitBatchedOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
) {
  const CHUNK = 400;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const apply of ops.slice(i, i + CHUNK)) {
      apply(batch);
    }
    await batch.commit();
  }
}

export async function deleteCategoryDoc(
  uid: string,
  id: string,
  linkedRefs: {
    transactionIds: string[];
    budgetIds: string[];
    recurringIds: string[];
  } = { transactionIds: [], budgetIds: [], recurringIds: [] }
) {
  const path = `users/${uid}/categories/${id}`;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const txId of linkedRefs.transactionIds) {
      ops.push(b =>
        b.update(doc(db, "users", uid, "transactions", txId), {
          categoryId: null,
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const bId of linkedRefs.budgetIds) {
      ops.push(b =>
        b.update(doc(db, "users", uid, "budgets", bId), {
          categoryId: null,
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const rId of linkedRefs.recurringIds) {
      ops.push(b =>
        b.update(doc(db, "users", uid, "recurring", rId), {
          categoryId: null,
          updatedAt: serverTimestamp(),
        })
      );
    }
    ops.push(b => b.delete(doc(db, "users", uid, "categories", id)));
    await commitBatchedOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createPaymentMethodDoc(uid: string, name: string) {
  const path = `users/${uid}/paymentMethods`;
  try {
    const ref = doc(collection(db, "users", uid, "paymentMethods"));
    await setDoc(ref, {
      userId: uid,
      name: sanitizeString(name, 100),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePaymentMethodDoc(
  uid: string,
  id: string,
  linkedRefs: {
    transactionIds: string[];
    recurringIds: string[];
  } = { transactionIds: [], recurringIds: [] }
) {
  const path = `users/${uid}/paymentMethods/${id}`;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const txId of linkedRefs.transactionIds) {
      ops.push(b =>
        b.update(doc(db, "users", uid, "transactions", txId), {
          paymentMethodId: null,
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const rId of linkedRefs.recurringIds) {
      ops.push(b =>
        b.update(doc(db, "users", uid, "recurring", rId), {
          paymentMethodId: null,
          updatedAt: serverTimestamp(),
        })
      );
    }
    ops.push(b => b.delete(doc(db, "users", uid, "paymentMethods", id)));
    await commitBatchedOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createTransactionDoc(
  uid: string,
  input: {
    amount: number;
    currency: Currency;
    type: "INCOME" | "EXPENSE";
    categoryId: string | null;
    paymentMethodId: string | null;
    occurredAt: Date;
    note?: string;
    tags?: string;
  }
) {
  const path = `users/${uid}/transactions`;
  try {
    const ref = doc(collection(db, "users", uid, "transactions"));
    await setDoc(ref, {
      userId: uid,
      amount: sanitizePositive(input.amount),
      currency: input.currency,
      type: input.type,
      categoryId: input.categoryId || null,
      paymentMethodId: input.paymentMethodId || null,
      occurredAt: input.occurredAt.toISOString(),
      note: sanitizeString(input.note, 500),
      tags: sanitizeString(input.tags, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTransactionDoc(
  uid: string,
  id: string,
  input: {
    amount: number;
    currency: Currency;
    type: "INCOME" | "EXPENSE";
    categoryId: string | null;
    paymentMethodId: string | null;
    occurredAt: Date;
    note?: string;
    tags?: string;
  }
) {
  const path = `users/${uid}/transactions/${id}`;
  try {
    await updateDoc(doc(db, "users", uid, "transactions", id), {
      amount: sanitizePositive(input.amount),
      currency: input.currency,
      type: input.type,
      categoryId: input.categoryId || null,
      paymentMethodId: input.paymentMethodId || null,
      occurredAt: input.occurredAt.toISOString(),
      note: sanitizeString(input.note, 500),
      tags: sanitizeString(input.tags, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTransactionDoc(uid: string, id: string) {
  const path = `users/${uid}/transactions/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "transactions", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createBudgetDoc(
  uid: string,
  input: {
    name: string;
    amount: number;
    currency: Currency;
    month: string;
    categoryId: string | null;
  }
) {
  const path = `users/${uid}/budgets`;
  try {
    const ref = doc(collection(db, "users", uid, "budgets"));
    await setDoc(ref, {
      userId: uid,
      name: sanitizeString(input.name, 120),
      amount: sanitizePositive(input.amount),
      currency: input.currency,
      month: input.month,
      categoryId: input.categoryId || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBudgetDoc(
  uid: string,
  id: string,
  input: {
    name: string;
    amount: number;
    currency: Currency;
    month: string;
    categoryId: string | null;
  }
) {
  const path = `users/${uid}/budgets/${id}`;
  try {
    await updateDoc(doc(db, "users", uid, "budgets", id), {
      name: sanitizeString(input.name, 120),
      amount: sanitizePositive(input.amount),
      currency: input.currency,
      month: input.month,
      categoryId: input.categoryId || null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteBudgetDoc(uid: string, id: string) {
  const path = `users/${uid}/budgets/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "budgets", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function copyBudgetsToMonthDoc(
  uid: string,
  sourceBudgets: BudgetDoc[],
  targetMonth: string,
  existingTargetBudgets: BudgetDoc[]
): Promise<number> {
  const path = `users/${uid}/budgets`;
  try {
    const existingKeys = new Set(
      existingTargetBudgets.map(
        b => `${b.name.trim().toLowerCase()}::${b.categoryId ?? ""}`
      )
    );
    const toClone = sourceBudgets.filter(
      b =>
        !existingKeys.has(
          `${b.name.trim().toLowerCase()}::${b.categoryId ?? ""}`
        )
    );
    if (toClone.length === 0) return 0;

    const ops = toClone.map(b => (batch: ReturnType<typeof writeBatch>) => {
      const ref = doc(collection(db, "users", uid, "budgets"));
      batch.set(ref, {
        userId: uid,
        name: sanitizeString(b.name, 120),
        amount: sanitizePositive(b.amount),
        currency: b.currency,
        month: targetMonth,
        categoryId: b.categoryId || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await commitBatchedOps(ops);
    return toClone.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createGoalDoc(
  uid: string,
  input: {
    name: string;
    targetAmount: number;
    currentAmount: number;
    currency: Currency;
    deadline?: Date;
  }
) {
  const path = `users/${uid}/goals`;
  try {
    const ref = doc(collection(db, "users", uid, "goals"));
    await setDoc(ref, {
      userId: uid,
      name: sanitizeString(input.name, 120),
      targetAmount: sanitizePositive(input.targetAmount),
      currentAmount: Math.max(0, Number(input.currentAmount || 0)),
      currency: input.currency,
      deadline: input.deadline ? input.deadline.toISOString().slice(0, 10) : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateGoalDoc(
  uid: string,
  id: string,
  input: {
    name?: string;
    targetAmount?: number;
    currentAmount?: number;
    currency?: Currency;
    deadline?: string | null;
  }
) {
  const path = `users/${uid}/goals/${id}`;
  try {
    const patch: Record<string, any> = { updatedAt: serverTimestamp() };
    if (input.name !== undefined) patch.name = sanitizeString(input.name, 120);
    if (input.targetAmount !== undefined)
      patch.targetAmount = sanitizePositive(input.targetAmount);
    if (input.currentAmount !== undefined)
      patch.currentAmount = Math.max(0, Number(input.currentAmount));
    if (input.currency !== undefined) patch.currency = input.currency;
    if (input.deadline !== undefined) patch.deadline = input.deadline;
    await updateDoc(doc(db, "users", uid, "goals", id), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGoalDoc(uid: string, id: string) {
  const path = `users/${uid}/goals/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "goals", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createRecurringDoc(
  uid: string,
  input: {
    amount: number;
    currency: Currency;
    type: "INCOME" | "EXPENSE";
    frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
    nextDate: Date;
    categoryId: string | null;
    paymentMethodId?: string | null;
    note?: string;
  }
) {
  const path = `users/${uid}/recurring`;
  try {
    const ref = doc(collection(db, "users", uid, "recurring"));
    await setDoc(ref, {
      userId: uid,
      amount: sanitizePositive(input.amount),
      currency: input.currency,
      type: input.type,
      frequency: input.frequency,
      nextDate: input.nextDate.toISOString().slice(0, 10),
      categoryId: input.categoryId || null,
      paymentMethodId: input.paymentMethodId || null,
      note: sanitizeString(input.note, 500),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleRecurringDoc(
  uid: string,
  id: string,
  active: boolean
) {
  const path = `users/${uid}/recurring/${id}`;
  try {
    await updateDoc(doc(db, "users", uid, "recurring", id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function advanceDateISO(dateStr: string, frequency: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  if (frequency === "WEEKLY") d.setDate(d.getDate() + 7);
  else if (frequency === "YEARLY") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

export async function executeRecurringNowDoc(uid: string, rec: RecurringDoc) {
  const path = `users/${uid}/recurring/${rec.id}`;
  try {
    const batch = writeBatch(db);
    const now = new Date();
    const txRef = doc(collection(db, "users", uid, "transactions"));
    batch.set(txRef, {
      userId: uid,
      amount: sanitizePositive(rec.amount),
      currency: rec.currency,
      type: rec.type,
      categoryId: rec.categoryId || null,
      paymentMethodId: rec.paymentMethodId || null,
      occurredAt: now.toISOString(),
      note: sanitizeString(rec.note, 500),
      tags: "متكررة",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const base =
      new Date(rec.nextDate) < now ? now.toISOString().slice(0, 10) : rec.nextDate;
    batch.update(doc(db, "users", uid, "recurring", rec.id), {
      nextDate: advanceDateISO(base, rec.frequency),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function executeDueRecurringBatchDoc(
  uid: string,
  dueList: RecurringDoc[]
): Promise<number> {
  if (!dueList.length) return 0;
  const path = `users/${uid}/recurring`;
  try {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const rec of dueList) {
      ops.push(batch => {
        const txRef = doc(collection(db, "users", uid, "transactions"));
        batch.set(txRef, {
          userId: uid,
          amount: sanitizePositive(rec.amount),
          currency: rec.currency,
          type: rec.type,
          categoryId: rec.categoryId || null,
          paymentMethodId: rec.paymentMethodId || null,
          occurredAt: now.toISOString(),
          note: sanitizeString(rec.note, 500),
          tags: "متكررة",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const base =
          new Date(rec.nextDate) < now ? todayStr : rec.nextDate;
        batch.update(doc(db, "users", uid, "recurring", rec.id), {
          nextDate: advanceDateISO(base, rec.frequency),
          updatedAt: serverTimestamp(),
        });
      });
    }
    await commitBatchedOps(ops);
    return dueList.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteRecurringDoc(uid: string, id: string) {
  const path = `users/${uid}/recurring/${id}`;
  try {
    await deleteDoc(doc(db, "users", uid, "recurring", id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Currency & Analytics Computation ---

function getSypFactor(currency: string, rates: ExchangeRates): number | null {
  if (currency === "SYP") return 1;
  if (currency === "USD") return rates.usdToSypRate > 0 ? rates.usdToSypRate : null;
  if (currency === "EUR") return rates.eurToSypRate > 0 ? rates.eurToSypRate : null;
  if (currency === "GBP") return rates.gbpToSypRate > 0 ? rates.gbpToSypRate : null;
  if (currency === "TRY") return rates.tryToSypRate > 0 ? rates.tryToSypRate : null;
  return null;
}

export function convertAmount(
  amount: number,
  fromCurrency: string,
  targetCurrency: Currency,
  rates: ExchangeRates
): number | null {
  if (fromCurrency === targetCurrency) return amount;
  const fromFactor = getSypFactor(fromCurrency, rates);
  const toFactor = getSypFactor(targetCurrency, rates);
  if (fromFactor === null || toFactor === null) return null;
  return (amount * fromFactor) / toFactor;
}

export function normalizeTransactions(
  rows: TransactionDoc[],
  displayCurrency: Currency,
  rates: ExchangeRates
) {
  return rows.map(row => {
    const converted = convertAmount(row.amount, row.currency, displayCurrency, rates);
    if (converted === null) {
      return {
        ...row,
        originalAmount: row.amount,
        originalCurrency: row.currency,
        convertedAmount: null as number | null,
      };
    }
    return {
      ...row,
      originalAmount: row.amount,
      originalCurrency: row.currency,
      amount: Number(converted.toFixed(2)),
      currency: displayCurrency,
      convertedAmount: converted,
    };
  });
}

export function computeDashboardAndAnalytics(params: {
  transactions: TransactionDoc[];
  budgets: BudgetDoc[];
  goals: GoalDoc[];
  recurring: RecurringDoc[];
  categories: CategoryDoc[];
  displayCurrency: Currency;
  budgetMonth: string;
  rates: ExchangeRates;
}) {
  const {
    transactions,
    budgets,
    goals,
    recurring,
    categories,
    displayCurrency,
    budgetMonth,
    rates,
  } = params;

  const normalized = normalizeTransactions(transactions, displayCurrency, rates);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const monthRows = normalized.filter(r => {
    const d = new Date(r.occurredAt);
    return d >= monthStart && d < monthEnd && r.convertedAmount !== null;
  });

  const income = monthRows
    .filter(r => r.type === "INCOME")
    .reduce((s, r) => s + (r.convertedAmount ?? 0), 0);
  const expenses = monthRows
    .filter(r => r.type === "EXPENSE")
    .reduce((s, r) => s + (r.convertedAmount ?? 0), 0);

  const todayKey = now.toDateString();
  const todayExpenses = normalized
    .filter(
      r =>
        r.type === "EXPENSE" &&
        r.convertedAmount !== null &&
        new Date(r.occurredAt).toDateString() === todayKey
    )
    .reduce((s, r) => s + (r.convertedAmount ?? 0), 0);

  const catSpendMap = new Map<string, number>();
  for (const r of monthRows.filter(r => r.type === "EXPENSE")) {
    const key = r.categoryId ?? "Uncategorized";
    catSpendMap.set(key, (catSpendMap.get(key) ?? 0) + (r.convertedAmount ?? 0));
  }

  // Budgets for selected budgetMonth
  const bStart = new Date(`${budgetMonth}-01T00:00:00`);
  const bEnd = new Date(`${budgetMonth}-31T23:59:59`);
  const budgetMonthExpenses = normalized.filter(r => {
    const d = new Date(r.occurredAt);
    return (
      r.type === "EXPENSE" &&
      r.convertedAmount !== null &&
      d >= bStart &&
      d <= bEnd
    );
  });

  const enrichedBudgets = budgets
    .filter(
      b =>
        b.month === budgetMonth &&
        convertAmount(b.amount, b.currency, displayCurrency, rates) !== null
    )
    .map(b => {
      const limit =
        convertAmount(b.amount, b.currency, displayCurrency, rates) ?? b.amount;
      const spent = budgetMonthExpenses
        .filter(t => b.categoryId == null || t.categoryId === b.categoryId)
        .reduce((s, t) => s + (t.convertedAmount ?? 0), 0);
      return {
        ...b,
        originalAmount: b.amount,
        originalCurrency: b.currency,
        amount: limit,
        currency: displayCurrency,
        spent,
        remaining: limit - spent,
      };
    });

  // Alerts
  const alerts: Array<{
    type: string;
    message: string;
    ratio?: number;
    nextDate?: string;
  }> = [];

  for (const b of enrichedBudgets) {
    if (b.amount > 0) {
      const ratio = b.spent / b.amount;
      if (ratio >= 0.8) {
        alerts.push({
          type: ratio >= 1 ? "budget_exceeded" : "budget_warning",
          message: b.name,
          ratio,
        });
      }
    }
  }
  for (const g of goals) {
    if (g.currentAmount >= g.targetAmount) {
      alerts.push({ type: "goal_reached", message: g.name });
    }
  }
  for (const r of recurring) {
    if (r.active && new Date(r.nextDate).getTime() - Date.now() < 3 * 86400000) {
      alerts.push({
        type: "recurring_due",
        message: r.note || "Recurring",
        nextDate: r.nextDate,
      });
    }
  }

  // Analytics over all valid transactions
  const validAll = normalized
    .filter(r => r.convertedAmount !== null)
    .slice()
    .sort(
      (a, b) =>
        new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
    );

  const allExpenses = validAll.filter(r => r.type === "EXPENSE");
  const allIncomes = validAll.filter(r => r.type === "INCOME");

  const daily = new Map<string, number>();
  const monthly = new Map<string, { income: number; expenses: number }>();

  for (const r of validAll) {
    const val = r.convertedAmount ?? 0;
    const d = r.occurredAt.slice(0, 10);
    const m = d.slice(0, 7);
    if (r.type === "EXPENSE") daily.set(d, (daily.get(d) ?? 0) + val);
    const cur = monthly.get(m) ?? { income: 0, expenses: 0 };
    cur[r.type === "INCOME" ? "income" : "expenses"] += val;
    monthly.set(m, cur);
  }

  const totalExpAll = allExpenses.reduce(
    (s, r) => s + (r.convertedAmount ?? 0),
    0
  );
  const totalIncAll = allIncomes.reduce(
    (s, r) => s + (r.convertedAmount ?? 0),
    0
  );
  const activeDays = Math.max(
    1,
    new Set(allExpenses.map(r => r.occurredAt.slice(0, 10))).size
  );

  const catLookup = new Map(categories.map(c => [c.id, c.name]));
  const totalExpCat = Array.from(catSpendMap.values()).reduce((a, b) => a + b, 0);
  const topCategories = Array.from(catSpendMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, amt]) => ({
      name: id === "Uncategorized" ? "Uncategorized" : (catLookup.get(id) ?? id),
      amount: Number(amt.toFixed(2)),
      sharePct: Number(((amt / Math.max(totalExpCat, 1)) * 100).toFixed(1)),
    }));

  const aiSummaryContext = {
    currency: displayCurrency,
    income: Number(income.toFixed(2)),
    expenses: Number(expenses.toFixed(2)),
    balance: Number((income - expenses).toFixed(2)),
    savingsRate:
      income > 0 ? Number((((income - expenses) / income) * 100).toFixed(1)) : 0,
    averageDailySpending: Number((totalExpAll / activeDays).toFixed(2)),
    transactionCount: validAll.length,
    topCategories,
    budgets: enrichedBudgets.slice(0, 8).map(b => ({
      name: b.name,
      limit: Number(b.amount.toFixed(2)),
      spent: Number(b.spent.toFixed(2)),
    })),
    goals: goals.slice(0, 8).map(g => ({
      name: g.name,
      current: g.currentAmount,
      target: g.targetAmount,
    })),
    recentNotes: normalized.slice(0, 8).map(r => ({
      type: r.type,
      amount: Number((r.convertedAmount ?? r.amount).toFixed(2)),
      note: r.note || (r.categoryId ? catLookup.get(r.categoryId) ?? "" : ""),
      date: r.occurredAt.slice(0, 10),
    })),
  };

  return {
    normalizedTransactions: normalized,
    dashboard: {
      balance: income - expenses,
      income,
      expenses,
      todayExpenses,
      spendingByCategory: Array.from(catSpendMap.entries()).map(
        ([categoryId, amount]) => ({ categoryId, amount })
      ),
    },
    analytics: {
      averageDailySpending: totalExpAll / activeDays,
      savingsRate: totalIncAll
        ? ((totalIncAll - totalExpAll) / totalIncAll) * 100
        : 0,
      largestExpenses: allExpenses
        .slice()
        .sort((a, b) => (b.convertedAmount ?? 0) - (a.convertedAmount ?? 0))
        .slice(0, 5),
      spendingOverTime: Array.from(daily.entries()).map(([date, amount]) => ({
        date,
        amount,
      })),
      monthlyComparison: Array.from(monthly.entries()).map(
        ([month, values]) => ({ month, ...values })
      ),
    },
    enrichedBudgets,
    alerts,
    aiSummaryContext,
  };
}

// --- Server AI Calls (Authenticated via Firebase ID Token) ---

async function authorizedAiFetch<T>(url: string, body: unknown): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error("Please sign in to use AI features.");
  }
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "AI request failed");
  }
  return data as T;
}

export function smartParseWithServerAI(params: {
  text: string;
  defaultCurrency: Currency;
  categories: CategoryDoc[];
}) {
  return authorizedAiFetch<{
    amount: number | null;
    currency: Currency;
    type: "EXPENSE" | "INCOME";
    categoryId: string | null;
    note: string;
    occurredAtISO: string;
    confidence: string;
    aiPowered: boolean;
  }>("/api/ai/smart-parse", {
    text: params.text,
    defaultCurrency: params.defaultCurrency,
    categories: params.categories.map(c => ({
      id: c.id,
      name: c.name,
      type: c.type,
    })),
  });
}

export function answerQuestionWithServerAI(params: {
  question: string;
  language: "ar" | "en";
  summaryContext: any;
}) {
  return authorizedAiFetch<{ answer: string; aiPowered: boolean }>(
    "/api/ai/answer",
    params
  );
}

export function fetchTipsWithServerAI(params: {
  language: "ar" | "en";
  summaryContext: any;
}) {
  return authorizedAiFetch<{
    tips: Array<{ type: string; title: string; message: string }>;
  }>("/api/ai/tips", params);
}
