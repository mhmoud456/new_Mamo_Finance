import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  Settings,
  Sun,
  Target,
  User as UserIcon,
  WalletCards,
} from "lucide-react";
import { CURRENCIES, dateValue, type Currency } from "@/lib/format";
import {
  ar,
  en,
  localizeAlert,
  localizeCategoryName,
  type Language,
} from "@/lib/i18n";
import {
  computeDashboardAndAnalytics,
  copyBudgetsToMonthDoc,
  createBudgetDoc,
  createCategoryDoc,
  createGoalDoc,
  createPaymentMethodDoc,
  createRecurringDoc,
  createTransactionDoc,
  DEFAULT_RATES,
  deleteBudgetDoc,
  deleteCategoryDoc,
  deleteGoalDoc,
  deletePaymentMethodDoc,
  deleteRecurringDoc,
  deleteTransactionDoc,
  ensureUserInitialized,
  executeDueRecurringBatchDoc,
  executeRecurringNowDoc,
  saveUserSettings,
  seedSampleShowcaseData,
  smartParseWithServerAI,
  subscribeUserFinance,
  toggleRecurringDoc,
  updateBudgetDoc,
  updateGoalDoc,
  updateTransactionDoc,
  type BudgetDoc,
  type CategoryDoc,
  type ExchangeRates,
  type GoalDoc,
  type PaymentMethodDoc,
  type RecurringDoc,
  type TransactionDoc,
  type UserProfileDoc,
} from "@/lib/firestoreFinance";
import { MamoLogo } from "@/components/finance/MamoLogo";
import { ConfirmDialog } from "@/components/finance/ConfirmDialog";
import { PrivacyDialog } from "@/components/finance/PrivacyDialog";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { LandingView } from "@/components/finance/LandingView";
import {
  TransactionDialog,
  type TransactionFormState,
} from "@/components/finance/TransactionDialog";
import { DashboardView } from "@/components/finance/DashboardView";
import { TransactionsView } from "@/components/finance/TransactionsView";
import { BudgetsView } from "@/components/finance/BudgetsView";
import { GoalsView } from "@/components/finance/GoalsView";
import { RecurringView } from "@/components/finance/RecurringView";
import { AnalyticsView } from "@/components/finance/AnalyticsView";
import { SettingsView } from "@/components/finance/SettingsView";

const NAV_ITEMS = [
  { key: "dashboard", icon: LayoutDashboard },
  { key: "transactions", icon: Receipt },
  { key: "budgets", icon: WalletCards },
  { key: "goals", icon: Target },
  { key: "recurring", icon: CalendarClock },
  { key: "analytics", icon: BarChart3 },
  { key: "settings", icon: Settings },
] as const;

const CHART_PALETTE = [
  "#0f766e",
  "#2563eb",
  "#f59e0b",
  "#e11d48",
  "#7c3aed",
  "#0891b2",
  "#16a34a",
];

type PendingDelete = {
  kind:
    | "transaction"
    | "budget"
    | "goal"
    | "recurring"
    | "category"
    | "paymentMethod";
  id: string;
} | null;

export default function Home() {
  const { user, loading, signingIn, loginWithGoogle, logout } = useAuth();

  const [language, setLanguage] = useState<Language>("ar");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [currency, setCurrency] = useState<Currency>("SYP");
  const [rates, setRates] = useState<ExchangeRates>(DEFAULT_RATES);

  const [profileLoaded, setProfileLoaded] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [runningDue, setRunningDue] = useState(false);
  const [copyingPrev, setCopyingPrev] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);

  const [categories, setCategories] = useState<CategoryDoc[]>([]);
  const [methods, setMethods] = useState<PaymentMethodDoc[]>([]);
  const [rawTransactions, setRawTransactions] = useState<TransactionDoc[]>([]);
  const [budgets, setBudgets] = useState<BudgetDoc[]>([]);
  const [goals, setGoals] = useState<GoalDoc[]>([]);
  const [recurring, setRecurring] = useState<RecurringDoc[]>([]);

  const [section, setSection] = useState("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickText, setQuickText] = useState("");
  const [smartParsing, setSmartParsing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [savingTx, setSavingTx] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState("");
  const [txType, setTxType] = useState<"INCOME" | "EXPENSE" | undefined>(
    undefined
  );
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(
    undefined
  );
  const [rangeFilter, setRangeFilter] = useState<"all" | "month" | "30d">(
    "all"
  );
  const [txSort, setTxSort] = useState<
    "newest" | "oldest" | "highest" | "lowest"
  >("newest");
  const [budgetMonth, setBudgetMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );

  const [form, setForm] = useState<TransactionFormState>({
    amount: "",
    type: "EXPENSE",
    currency: "SYP",
    categoryId: "",
    paymentMethodId: "",
    occurredAt: dateValue(),
    note: "",
  });

  const t = language === "ar" ? ar : en;

  useEffect(() => {
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [language, theme]);

  useEffect(() => {
    if (!user) {
      setProfileLoaded(false);
      setCloudLoading(false);
      setCategories([]);
      setMethods([]);
      setRawTransactions([]);
      setBudgets([]);
      setGoals([]);
      setRecurring([]);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    setCloudLoading(true);

    (async () => {
      try {
        await ensureUserInitialized(user);
        if (cancelled) return;

        unsubscribe = subscribeUserFinance(user.uid, {
          onProfile: (p: UserProfileDoc | null) => {
            if (p && !profileLoaded) {
              setLanguage((p.language as Language) || "ar");
              setTheme((p.theme as "light" | "dark") || "light");
              setCurrency((p.defaultCurrency as Currency) || "SYP");
              setRates({
                usdToSypRate: Number(p.usdToSypRate ?? DEFAULT_RATES.usdToSypRate),
                eurToSypRate: Number(p.eurToSypRate ?? DEFAULT_RATES.eurToSypRate),
                gbpToSypRate: Number(p.gbpToSypRate ?? DEFAULT_RATES.gbpToSypRate),
                tryToSypRate: Number(p.tryToSypRate ?? DEFAULT_RATES.tryToSypRate),
              });
              setProfileLoaded(true);
            }
            setCloudLoading(false);
          },
          onCategories: setCategories,
          onMethods: setMethods,
          onTransactions: setRawTransactions,
          onBudgets: setBudgets,
          onGoals: setGoals,
          onRecurring: setRecurring,
          onError: err => {
            console.error(err);
            setCloudLoading(false);
            toast.error(
              language === "ar"
                ? "تعذر مزامنة البيانات السحابية"
                : "Could not sync cloud data"
            );
          },
        });
      } catch (err: any) {
        console.error(err);
        if (!cancelled) {
          setCloudLoading(false);
          toast.error(
            language === "ar"
              ? "تعذر تهيئة الحساب السحابي"
              : "Could not initialize cloud ledger"
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const computed = useMemo(
    () =>
      computeDashboardAndAnalytics({
        transactions: rawTransactions,
        budgets,
        goals,
        recurring,
        categories,
        displayCurrency: currency,
        budgetMonth,
        rates,
      }),
    [
      rawTransactions,
      budgets,
      goals,
      recurring,
      categories,
      currency,
      budgetMonth,
      rates,
    ]
  );

  const categoryMap = useMemo(
    () =>
      new Map(
        categories.map(c => [c.id, { name: c.name, color: c.color }])
      ),
    [categories]
  );

  const paymentMap = useMemo(
    () => new Map(methods.map(m => [m.id, m.name])),
    [methods]
  );

  const dialogCategories = useMemo(
    () => categories.filter(c => c.type === form.type),
    [categories, form.type]
  );

  const pieData = useMemo(
    () =>
      computed.dashboard.spendingByCategory.map((item, index) => {
        const cat = categoryMap.get(String(item.categoryId));
        return {
          name: cat ? localizeCategoryName(cat.name, language) : t.uncategorized,
          value: item.amount,
          fill: cat?.color || CHART_PALETTE[index % CHART_PALETTE.length],
        };
      }),
    [
      computed.dashboard.spendingByCategory,
      categoryMap,
      language,
      t.uncategorized,
    ]
  );

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const thirtyDaysAgo = now.getTime() - 30 * 86400000;

    let rows = computed.normalizedTransactions.filter(row => {
      if (txType && row.type !== txType) return false;
      if (categoryFilter && row.categoryId !== categoryFilter) return false;
      if (rangeFilter === "month" && !row.occurredAt.startsWith(monthPrefix)) {
        return false;
      }
      if (
        rangeFilter === "30d" &&
        new Date(row.occurredAt).getTime() < thirtyDaysAgo
      ) {
        return false;
      }
      if (q) {
        const cat = row.categoryId ? categoryMap.get(row.categoryId) : undefined;
        const catName = cat
          ? localizeCategoryName(cat.name, language).toLowerCase()
          : "";
        const hay = `${row.note} ${row.tags} ${catName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows = rows.slice().sort((a, b) => {
      if (txSort === "oldest") {
        return (
          new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
        );
      }
      if (txSort === "highest") {
        return (
          (b.convertedAmount ?? b.amount) - (a.convertedAmount ?? a.amount)
        );
      }
      if (txSort === "lowest") {
        return (
          (a.convertedAmount ?? a.amount) - (b.convertedAmount ?? b.amount)
        );
      }
      return (
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
      );
    });

    return rows;
  }, [
    computed.normalizedTransactions,
    search,
    txType,
    categoryFilter,
    rangeFilter,
    txSort,
    categoryMap,
    language,
  ]);

  const resetForm = (nextCurrency = currency) => {
    setForm({
      amount: "",
      type: "EXPENSE",
      currency: nextCurrency,
      categoryId: "",
      paymentMethodId: "",
      occurredAt: dateValue(),
      note: "",
    });
  };

  const runSync = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setSyncing(true);
    try {
      return await fn();
    } catch (err: any) {
      toast.error(err?.message || "Sync failed");
      return undefined;
    } finally {
      setSyncing(false);
    }
  };

  const dueRecurring = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    return recurring.filter(
      r => r.active && String(r.nextDate).slice(0, 10) <= todayStr
    );
  }, [recurring]);

  const prevMonthInfo = useMemo(() => {
    const [y, m] = budgetMonth.split("-").map(Number);
    if (!y || !m) return { prevBudgets: [] as BudgetDoc[], currentBudgets: [] as BudgetDoc[] };
    const d = new Date(y, m - 2, 1);
    const prevKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return {
      prevBudgets: budgets.filter(b => b.month === prevKey),
      currentBudgets: budgets.filter(b => b.month === budgetMonth),
    };
  }, [budgets, budgetMonth]);

  const handleSignIn = async () => {
    try {
      await loginWithGoogle();
    } catch (err: any) {
      const code = String(err?.code || "");
      const msg = String(err?.message || "");
      if (code.includes("popup-blocked") || msg.includes("popup-blocked")) {
        toast.error(
          language === "ar"
            ? "المتصفح منع النافذة المنبثقة. اسمح بالنوافذ المنبثقة أو افتح التطبيق في متصفح Chrome/Safari."
            : "Popup was blocked. Please allow popups or open the app in Chrome/Safari."
        );
      } else if (
        !code.includes("popup-closed-by-user") &&
        !msg.includes("popup-closed-by-user")
      ) {
        toast.error(
          language === "ar"
            ? "تعذر تسجيل الدخول بحساب Google"
            : "Google Sign-In failed"
        );
      }
    }
  };

  const handleRunAllDue = async () => {
    if (!user || dueRecurring.length === 0) return;
    setRunningDue(true);
    try {
      const count = await runSync(() =>
        executeDueRecurringBatchDoc(user.uid, dueRecurring)
      );
      if (count) {
        toast.success(
          language === "ar"
            ? `تم تنفيذ ${count} معاملات متكررة مستحقة`
            : `Executed ${count} due recurring schedule(s)`
        );
      }
    } finally {
      setRunningDue(false);
    }
  };

  const handleCopyPrevMonth = async () => {
    if (!user || prevMonthInfo.prevBudgets.length === 0) return;
    setCopyingPrev(true);
    try {
      const copied = await runSync(() =>
        copyBudgetsToMonthDoc(
          user.uid,
          prevMonthInfo.prevBudgets,
          budgetMonth,
          prevMonthInfo.currentBudgets
        )
      );
      if (copied && copied > 0) {
        toast.success(
          language === "ar"
            ? `تم نسخ ${copied} ميزانية للشهر المحدد`
            : `Copied ${copied} budget(s) to ${budgetMonth}`
        );
      } else {
        toast.info(
          language === "ar"
            ? "جميع ميزانيات الشهر السابق موجودة بالفعل"
            : "Previous month's budgets already exist here"
        );
      }
    } finally {
      setCopyingPrev(false);
    }
  };

  const handleSmartAdd = async () => {
    const trimmed = quickText.trim();
    if (trimmed.length < 2) {
      toast.error(
        language === "ar"
          ? "اكتب مبلغاً ووصفاً مثل: 25 دولار غداء"
          : "Enter an amount and description, e.g. 25 USD lunch"
      );
      return;
    }
    setSmartParsing(true);
    try {
      const res = await smartParseWithServerAI({
        text: trimmed,
        defaultCurrency: currency,
        categories,
      });
      setEditingId(null);
      setForm({
        amount: res.amount ? String(res.amount) : "",
        type: res.type,
        currency: res.currency as Currency,
        categoryId: res.categoryId ? String(res.categoryId) : "",
        paymentMethodId: methods[0]?.id ?? "",
        occurredAt: dateValue(new Date(res.occurredAtISO)),
        note: res.note,
      });
      setShowAdd(true);
    } catch (err: any) {
      toast.error(
        language === "ar"
          ? "الذكاء الاصطناعي غير متوفر حالياً، تم فتح نموذج الإدخال اليدوي"
          : "AI unavailable, opened manual transaction form"
      );
      setEditingId(null);
      setForm({
        amount: "",
        type: "EXPENSE",
        currency: currency,
        categoryId: categories[0]?.id ?? "",
        paymentMethodId: methods[0]?.id ?? "",
        occurredAt: dateValue(),
        note: trimmed,
      });
      setShowAdd(true);
    } finally {
      setSmartParsing(false);
    }
  };

  const openNewTransaction = () => {
    setEditingId(null);
    resetForm(currency);
    setShowAdd(true);
  };

  const openEditTransaction = (row: any) => {
    setEditingId(String(row.id));
    setForm({
      amount: String(row.originalAmount ?? row.amount),
      type: row.type,
      currency: (row.originalCurrency ?? row.currency) as Currency,
      categoryId: row.categoryId ? String(row.categoryId) : "",
      paymentMethodId: row.paymentMethodId ? String(row.paymentMethodId) : "",
      occurredAt: dateValue(new Date(row.occurredAt)),
      note: row.note ?? "",
    });
    setShowAdd(true);
  };

  const submitTransaction = async () => {
    if (!user) return;
    if (!form.amount || Number(form.amount) <= 0 || !form.categoryId) {
      toast.error(
        language === "ar" ? "أدخل المبلغ والفئة" : "Enter amount and category"
      );
      return;
    }
    setSavingTx(true);
    const payload = {
      amount: Number(form.amount),
      currency: form.currency,
      type: form.type,
      categoryId: form.categoryId || null,
      paymentMethodId: form.paymentMethodId || null,
      occurredAt: new Date(form.occurredAt),
      note: form.note.trim() || undefined,
    };

    try {
      await runSync(async () => {
        if (editingId) {
          await updateTransactionDoc(user.uid, editingId, payload);
          toast.success(
            language === "ar" ? "تم تحديث المعاملة" : "Transaction updated"
          );
        } else {
          await createTransactionDoc(user.uid, payload);
          toast.success(
            language === "ar" ? "تم حفظ المعاملة" : "Transaction saved"
          );
        }
      });
      setShowAdd(false);
      setEditingId(null);
      setQuickText("");
      resetForm();
    } finally {
      setSavingTx(false);
    }
  };

  const confirmDeleteAction = async () => {
    if (!user || !pendingDelete) return;
    setDeleting(true);
    try {
      await runSync(async () => {
        const { kind, id } = pendingDelete;
        if (kind === "transaction") {
          await deleteTransactionDoc(user.uid, id);
          toast.success(
            language === "ar" ? "تم حذف المعاملة" : "Transaction deleted"
          );
        } else if (kind === "budget") {
          await deleteBudgetDoc(user.uid, id);
          toast.success(
            language === "ar" ? "تم حذف الميزانية" : "Budget deleted"
          );
        } else if (kind === "goal") {
          await deleteGoalDoc(user.uid, id);
          toast.success(language === "ar" ? "تم حذف الهدف" : "Goal deleted");
        } else if (kind === "recurring") {
          await deleteRecurringDoc(user.uid, id);
          toast.success(
            language === "ar" ? "تم حذف المعاملة المتكررة" : "Recurring deleted"
          );
        } else if (kind === "category") {
          await deleteCategoryDoc(user.uid, id, {
            transactionIds: rawTransactions
              .filter(tx => tx.categoryId === id)
              .map(tx => tx.id),
            budgetIds: budgets
              .filter(b => b.categoryId === id)
              .map(b => b.id),
            recurringIds: recurring
              .filter(r => r.categoryId === id)
              .map(r => r.id),
          });
          toast.success(
            language === "ar" ? "تم حذف الفئة" : "Category deleted"
          );
        } else if (kind === "paymentMethod") {
          await deletePaymentMethodDoc(user.uid, id, {
            transactionIds: rawTransactions
              .filter(tx => tx.paymentMethodId === id)
              .map(tx => tx.id),
            recurringIds: recurring
              .filter(r => r.paymentMethodId === id)
              .map(r => r.id),
          });
          toast.success(
            language === "ar" ? "تم حذف طريقة الدفع" : "Payment method deleted"
          );
        }
      });
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const persistQuickPreference = (next: {
    language?: Language;
    theme?: "light" | "dark";
    defaultCurrency?: Currency;
  }) => {
    const nextLang = next.language ?? language;
    const nextTheme = next.theme ?? theme;
    const nextCurrency = next.defaultCurrency ?? currency;
    setLanguage(nextLang);
    setTheme(nextTheme);
    setCurrency(nextCurrency);
    if (!user) return;
    void runSync(() =>
      saveUserSettings(user.uid, {
        language: nextLang,
        theme: nextTheme,
        defaultCurrency: nextCurrency,
        ...rates,
      })
    );
  };

  const handleLoadSample = async () => {
    if (!user) return;
    setLoadingSample(true);
    try {
      await runSync(() =>
        seedSampleShowcaseData(user.uid, categories, methods, language)
      );
      toast.success(
        language === "ar"
          ? "تمت إضافة البيانات الاستكشافية بنجاح"
          : "Sample data added"
      );
    } finally {
      setLoadingSample(false);
    }
  };

  const handleExport = (kind: "csv" | "json") => {
    let content = "";
    if (kind === "json") {
      content = JSON.stringify(filteredTransactions, null, 2);
    } else {
      const headers = [
        "Date",
        "Type",
        "Amount",
        "Currency",
        "Category",
        "PaymentMethod",
        "Note",
      ];
      const escape = (val: unknown) =>
        `"${String(val ?? "").replace(/"/g, '""')}"`;
      const lines = filteredTransactions.map(row => {
        const cat = row.categoryId
          ? categoryMap.get(String(row.categoryId))?.name ?? ""
          : "";
        const pay = row.paymentMethodId
          ? paymentMap.get(String(row.paymentMethodId)) ?? ""
          : "";
        return [
          row.occurredAt,
          row.type,
          row.originalAmount ?? row.amount,
          row.originalCurrency ?? row.currency,
          cat,
          pay,
          row.note,
        ]
          .map(escape)
          .join(",");
      });
      content = "\uFEFF" + [headers.join(","), ...lines].join("\n");
    }

    const blob = new Blob([content], {
      type: kind === "csv" ? "text/csv;charset=utf-8" : "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mamo-finance-${new Date().toISOString().slice(0, 10)}.${kind}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <MamoLogo size={52} syncing />
          <div className="h-6 w-6 animate-spin rounded-full border-3 border-primary border-t-transparent" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        t={t}
        language={language}
        theme={theme}
        onLanguage={() => setLanguage(language === "ar" ? "en" : "ar")}
        onToggleTheme={() => setTheme(theme === "light" ? "dark" : "light")}
        onSignIn={() => void handleSignIn()}
        signingIn={signingIn}
      />
    );
  }

  const navigateTo = (key: string) => {
    setSection(key);
    setMobileOpen(false);
  };

  const alertItems = computed.alerts;

  return (
    <div
      className="min-h-screen bg-background text-foreground"
      dir={language === "ar" ? "rtl" : "ltr"}
    >
      <OfflineIndicator />
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-68 flex-col border-e border-border/80 bg-card p-5 lg:flex">
        <div className="flex items-center gap-3 border-b border-border/70 pb-5">
          <MamoLogo size={40} syncing={syncing || cloudLoading} />
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight">{t.appName}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {syncing || cloudLoading ? t.syncing : t.upToDate}
            </p>
          </div>
        </div>

        <nav className="mt-6 flex-1 space-y-1">
          {NAV_ITEMS.map(item => {
            const active = section === item.key;
            return (
              <button
                key={item.key}
                onClick={() => navigateTo(item.key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{t[item.key]}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-border/70 pt-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.name || "User"}
                className="h-8 w-8 shrink-0 rounded-full object-cover"
              />
            ) : (
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <UserIcon className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">
                {user.name || "Mamo User"}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
            onClick={() => void logout()}
          >
            <LogOut className="h-4 w-4" />
            <span>{t.signOut}</span>
          </Button>
        </div>
      </aside>

      <div className="lg:ms-68">
        <header className="sticky top-0 z-20 flex h-18 items-center justify-between border-b border-border/80 bg-background/90 px-5 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button size="icon" variant="outline" className="lg:hidden">
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side={language === "ar" ? "right" : "left"}>
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2.5">
                    <MamoLogo size={32} syncing={syncing || cloudLoading} />
                    <span>{t.appName}</span>
                  </SheetTitle>
                </SheetHeader>
                <div className="mt-6 space-y-1.5">
                  {NAV_ITEMS.map(item => (
                    <Button
                      key={item.key}
                      variant={section === item.key ? "default" : "ghost"}
                      className="w-full justify-start gap-3"
                      onClick={() => navigateTo(item.key)}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{t[item.key]}</span>
                    </Button>
                  ))}
                  <div className="border-t border-border/70 pt-3">
                    <Button
                      variant="ghost"
                      className="w-full justify-start gap-3 text-muted-foreground"
                      onClick={() => void logout()}
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{t.signOut}</span>
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <div>
              <p className="text-xs text-muted-foreground">
                {t.welcome}
                {user.name ? `، ${user.name.split(" ")[0]}` : ""}
              </p>
              <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                {t[section as keyof typeof t] as string}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <PWAInstallButton />
            <Select
              value={currency}
              onValueChange={v =>
                persistQuickPreference({ defaultCurrency: v as Currency })
              }
            >
              <SelectTrigger className="h-9 w-22 text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map(c => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              size="sm"
              variant="ghost"
              className="hidden h-9 gap-1 px-2.5 text-xs font-semibold sm:inline-flex"
              onClick={() =>
                persistQuickPreference({
                  language: language === "ar" ? "en" : "ar",
                })
              }
              title={t.language}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{language === "ar" ? "EN" : "عربي"}</span>
            </Button>

            <Popover>
              <PopoverTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="relative h-9 w-9"
                  title={t.alertsTitle}
                >
                  <Bell className="h-4 w-4" />
                  {alertItems.length > 0 ? (
                    <span className="absolute -end-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">
                      {alertItems.length}
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-3">
                <p className="border-b border-border/70 pb-2 text-xs font-bold">
                  {t.alertsTitle}
                </p>
                {alertItems.length ? (
                  <div className="mt-2 space-y-2">
                    {alertItems.map((raw, idx) => {
                      const info = localizeAlert(raw, language);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            navigateTo(
                              raw.type.startsWith("budget")
                                ? "budgets"
                                : raw.type === "goal_reached"
                                  ? "goals"
                                  : "recurring"
                            )
                          }
                          className="flex w-full items-start gap-2.5 rounded-lg p-2 text-start text-xs transition hover:bg-muted"
                        >
                          {info.severity === "success" ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : info.severity === "danger" ||
                            info.severity === "warning" ? (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                          ) : (
                            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                          )}
                          <div>
                            <p className="font-semibold">{info.title}</p>
                            <p className="text-muted-foreground">
                              {info.detail}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    {t.noAlerts}
                  </p>
                )}
              </PopoverContent>
            </Popover>

            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9"
              onClick={() =>
                persistQuickPreference({
                  theme: theme === "light" ? "dark" : "light",
                })
              }
              title={theme === "light" ? t.dark : t.light}
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>

            <Button
              size="sm"
              className="hidden gap-1.5 whitespace-nowrap sm:flex"
              onClick={openNewTransaction}
            >
              <Plus className="h-4 w-4" />
              <span>{t.add}</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] p-5 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              {section === "dashboard" && (
                <DashboardView
                  t={t}
                  lang={language}
                  data={computed.dashboard}
                  loading={cloudLoading}
                  pieData={pieData}
                  currency={currency}
                  transactions={computed.normalizedTransactions}
                  categoryMap={categoryMap}
                  paymentMap={paymentMap}
                  alerts={alertItems}
                  budgets={computed.enrichedBudgets}
                  goals={goals}
                  onNavigate={navigateTo}
                  onEditTransaction={openEditTransaction}
                  onDeleteTransaction={id =>
                    setPendingDelete({ kind: "transaction", id })
                  }
                  onLoadSample={() => void handleLoadSample()}
                  loadingSample={loadingSample}
                  dueRecurringCount={dueRecurring.length}
                  onRunAllDue={() => void handleRunAllDue()}
                  runningDue={runningDue}
                />
              )}

              {section === "transactions" && (
                <TransactionsView
                  t={t}
                  lang={language}
                  data={filteredTransactions}
                  categories={categories}
                  search={search}
                  setSearch={setSearch}
                  txType={txType}
                  setTxType={setTxType}
                  categoryFilter={categoryFilter}
                  setCategoryFilter={setCategoryFilter}
                  rangeFilter={rangeFilter}
                  setRangeFilter={setRangeFilter}
                  txSort={txSort}
                  setTxSort={setTxSort}
                  categoryMap={categoryMap}
                  paymentMap={paymentMap}
                  onAddNew={openNewTransaction}
                  onEdit={openEditTransaction}
                  onDelete={id => setPendingDelete({ kind: "transaction", id })}
                  onExport={handleExport}
                />
              )}

              {section === "budgets" && (
                <BudgetsView
                  t={t}
                  lang={language}
                  data={computed.enrichedBudgets}
                  currency={currency}
                  month={budgetMonth}
                  setMonth={setBudgetMonth}
                  categories={categories}
                  onCreate={input =>
                    void runSync(async () => {
                      await createBudgetDoc(user.uid, input);
                      toast.success(
                        language === "ar" ? "تم حفظ الميزانية" : "Budget saved"
                      );
                    })
                  }
                  onUpdate={input =>
                    void runSync(async () => {
                      await updateBudgetDoc(user.uid, input.id, input);
                      toast.success(
                        language === "ar"
                          ? "تم تحديث الميزانية"
                          : "Budget updated"
                      );
                    })
                  }
                  onDelete={id => setPendingDelete({ kind: "budget", id })}
                  canCopyPrevMonth={prevMonthInfo.prevBudgets.length > 0}
                  onCopyPrevMonth={() => void handleCopyPrevMonth()}
                  copyingPrev={copyingPrev}
                />
              )}

              {section === "goals" && (
                <GoalsView
                  t={t}
                  lang={language}
                  data={goals}
                  currency={currency}
                  onCreate={input =>
                    void runSync(async () => {
                      await createGoalDoc(user.uid, input);
                      toast.success(
                        language === "ar" ? "تم حفظ الهدف" : "Goal saved"
                      );
                    })
                  }
                  onUpdate={input =>
                    void runSync(async () => {
                      await updateGoalDoc(user.uid, input.id, input);
                      toast.success(
                        language === "ar" ? "تم تحديث الهدف" : "Goal updated"
                      );
                    })
                  }
                  onDelete={id => setPendingDelete({ kind: "goal", id })}
                />
              )}

              {section === "recurring" && (
                <RecurringView
                  t={t}
                  lang={language}
                  data={recurring}
                  currency={currency}
                  categories={categories}
                  onCreate={input =>
                    void runSync(async () => {
                      await createRecurringDoc(user.uid, input);
                      toast.success(
                        language === "ar"
                          ? "تم حفظ المعاملة المتكررة"
                          : "Recurring saved"
                      );
                    })
                  }
                  onToggle={(id, active) =>
                    void runSync(() => toggleRecurringDoc(user.uid, id, active))
                  }
                  onExecuteNow={id => {
                    const rec = recurring.find(r => r.id === id);
                    if (!rec) return;
                    void runSync(async () => {
                      await executeRecurringNowDoc(user.uid, rec);
                      toast.success(
                        language === "ar"
                          ? "تم تنفيذ المعاملة المتكررة وإضافتها للسجل"
                          : "Recurring transaction recorded"
                      );
                    });
                  }}
                  onDelete={id => setPendingDelete({ kind: "recurring", id })}
                  dueRecurringCount={dueRecurring.length}
                  onRunAllDue={() => void handleRunAllDue()}
                  runningDue={runningDue}
                />
              )}

              {section === "analytics" && (
                <AnalyticsView
                  t={t}
                  lang={language}
                  pieData={pieData}
                  data={computed.dashboard}
                  advanced={computed.analytics}
                  currency={currency}
                  categoryMap={categoryMap}
                  aiSummaryContext={computed.aiSummaryContext}
                />
              )}

              {section === "settings" && (
                <SettingsView
                  t={t}
                  lang={language}
                  theme={theme}
                  currency={currency}
                  rates={rates}
                  categories={categories}
                  methods={methods}
                  user={user}
                  onSignOut={() => void logout()}
                  onOpenPrivacy={() => setShowPrivacy(true)}
                  onCreateCategory={input =>
                    void runSync(async () => {
                      await createCategoryDoc(user.uid, input);
                      toast.success(
                        language === "ar" ? "تمت إضافة الفئة" : "Category added"
                      );
                    })
                  }
                  onDeleteCategory={id =>
                    setPendingDelete({ kind: "category", id })
                  }
                  onCreateMethod={name =>
                    void runSync(async () => {
                      await createPaymentMethodDoc(user.uid, name);
                      toast.success(
                        language === "ar"
                          ? "تمت إضافة طريقة الدفع"
                          : "Payment method added"
                      );
                    })
                  }
                  onDeleteMethod={id =>
                    setPendingDelete({ kind: "paymentMethod", id })
                  }
                  onSave={next => {
                    setLanguage(next.language);
                    setTheme(next.theme);
                    setCurrency(next.defaultCurrency);
                    setRates({
                      usdToSypRate: next.usdToSypRate,
                      eurToSypRate: next.eurToSypRate,
                      gbpToSypRate: next.gbpToSypRate,
                      tryToSypRate: next.tryToSypRate,
                    });
                    void runSync(async () => {
                      await saveUserSettings(user.uid, next);
                      toast.success(
                        language === "ar"
                          ? "تم حفظ الإعدادات"
                          : "Settings saved"
                      );
                    });
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AnimatePresence>
        {showAdd && (
          <TransactionDialog
            t={t}
            lang={language}
            form={form}
            setForm={setForm}
            categories={dialogCategories}
            methods={methods}
            onClose={() => {
              setShowAdd(false);
              setEditingId(null);
            }}
            onSubmit={() => void submitTransaction()}
            loading={savingTx}
            editing={Boolean(editingId)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPrivacy && (
          <PrivacyDialog
            open={showPrivacy}
            lang={language}
            onClose={() => setShowPrivacy(false)}
          />
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={t.confirmDeleteTitle}
        description={
          pendingDelete?.kind === "category"
            ? t.confirmDeleteCategoryDesc
            : pendingDelete?.kind === "paymentMethod"
              ? t.confirmDeleteMethodDesc
              : t.confirmDeleteDesc
        }
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        onConfirm={() => void confirmDeleteAction()}
        onCancel={() => setPendingDelete(null)}
        loading={deleting}
      />

      <Button
        className="fixed bottom-6 end-6 h-13 w-13 rounded-full shadow-lg sm:hidden"
        onClick={openNewTransaction}
        aria-label={t.add}
      >
        <Plus className="h-5 w-5" />
      </Button>
    </div>
  );
}
