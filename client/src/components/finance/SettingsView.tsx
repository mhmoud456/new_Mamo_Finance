import { useEffect, useState } from "react";
import {
  CreditCard,
  LogOut,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AuthUser } from "@/_core/hooks/useAuth";
import { CURRENCIES, type Currency } from "@/lib/format";
import {
  localizeCategoryName,
  localizePaymentMethod,
  type Dictionary,
  type Language,
} from "@/lib/i18n";

export function SettingsView({
  t,
  lang,
  theme,
  currency,
  rates,
  categories,
  methods,
  user,
  onSignOut,
  onOpenPrivacy,
  onCreateCategory,
  onDeleteCategory,
  onCreateMethod,
  onDeleteMethod,
  onSave,
}: {
  t: Dictionary;
  lang: Language;
  theme: "light" | "dark";
  currency: Currency;
  rates: {
    usdToSypRate: number;
    eurToSypRate: number;
    gbpToSypRate: number;
    tryToSypRate: number;
  };
  categories: any[];
  methods: any[];
  user: AuthUser;
  onSignOut: () => void;
  onOpenPrivacy: () => void;
  onCreateCategory: (input: {
    name: string;
    type: "INCOME" | "EXPENSE";
    color?: string;
  }) => void;
  onDeleteCategory: (id: string) => void;
  onCreateMethod: (name: string) => void;
  onDeleteMethod: (id: string) => void;
  onSave: (next: {
    language: Language;
    theme: "light" | "dark";
    defaultCurrency: Currency;
    usdToSypRate: number;
    eurToSypRate: number;
    gbpToSypRate: number;
    tryToSypRate: number;
  }) => void;
}) {
  const [nextLanguage, setNextLanguage] = useState<Language>(lang);
  const [nextTheme, setNextTheme] = useState<"light" | "dark">(theme);
  const [nextCurrency, setNextCurrency] = useState<Currency>(currency);
  const [usdRate, setUsdRate] = useState(String(rates.usdToSypRate));
  const [eurRate, setEurRate] = useState(String(rates.eurToSypRate));
  const [gbpRate, setGbpRate] = useState(String(rates.gbpToSypRate));
  const [tryRate, setTryRate] = useState(String(rates.tryToSypRate));

  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [catColor, setCatColor] = useState("#0f766e");

  const [methodName, setMethodName] = useState("");

  useEffect(() => {
    setNextLanguage(lang);
    setNextTheme(theme);
    setNextCurrency(currency);
    setUsdRate(String(rates.usdToSypRate));
    setEurRate(String(rates.eurToSypRate));
    setGbpRate(String(rates.gbpToSypRate));
    setTryRate(String(rates.tryToSypRate));
  }, [lang, theme, currency, rates]);

  const submitCategory = () => {
    if (!catName.trim()) return;
    onCreateCategory({ name: catName.trim(), type: catType, color: catColor });
    setCatName("");
  };

  const submitMethod = () => {
    if (!methodName.trim()) return;
    onCreateMethod(methodName.trim());
    setMethodName("");
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">{t.settings}</h2>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold">{t.accountTitle}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.name || "User"}
                className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <User className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">{user.name || "Mamo User"}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onOpenPrivacy}
              className="gap-1.5 text-muted-foreground"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t.privacyTerms}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onSignOut}
              className="gap-2"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.signOut}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardContent className="space-y-5 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs text-muted-foreground">{t.language}</Label>
              <Select
                value={nextLanguage}
                onValueChange={v => setNextLanguage(v as Language)}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ar">العربية</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">{t.currency}</Label>
              <Select
                value={nextCurrency}
                onValueChange={v => setNextCurrency(v as Currency)}
              >
                <SelectTrigger className="mt-1.5">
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
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground">{t.themeLabel}</Label>
            <Tabs
              value={nextTheme}
              onValueChange={v => setNextTheme(v as "light" | "dark")}
              className="mt-1.5"
            >
              <TabsList>
                <TabsTrigger value="light">
                  <Sun className="me-1.5 h-4 w-4" />
                  {t.light}
                </TabsTrigger>
                <TabsTrigger value="dark">
                  <Moon className="me-1.5 h-4 w-4" />
                  {t.dark}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="border-t border-border/70 pt-4">
            <Label className="text-sm font-semibold">{t.exchangeRatesTitle}</Label>
            <p className="mt-1 text-xs text-muted-foreground">
              {t.exchangeRatesDesc}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label className="text-xs text-muted-foreground">1 USD → SYP</Label>
                <Input
                  type="number"
                  min="0.0001"
                  step="0.01"
                  value={usdRate}
                  onChange={e => setUsdRate(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">1 EUR → SYP</Label>
                <Input
                  type="number"
                  min="0.0001"
                  step="0.01"
                  value={eurRate}
                  onChange={e => setEurRate(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">1 GBP → SYP</Label>
                <Input
                  type="number"
                  min="0.0001"
                  step="0.01"
                  value={gbpRate}
                  onChange={e => setGbpRate(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">1 TRY → SYP</Label>
                <Input
                  type="number"
                  min="0.0001"
                  step="0.01"
                  value={tryRate}
                  onChange={e => setTryRate(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
            </div>
          </div>

          <Button
            onClick={() =>
              onSave({
                language: nextLanguage,
                theme: nextTheme,
                defaultCurrency: nextCurrency,
                usdToSypRate: Number(usdRate) || 132,
                eurToSypRate: Number(eurRate) || 142,
                gbpToSypRate: Number(gbpRate) || 168,
                tryToSypRate: Number(tryRate) || 3.8,
              })
            }
          >
            {t.save}
          </Button>
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardHeader>
          <CardTitle className="text-base font-bold">
            {t.categoriesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              value={catName}
              onChange={e => setCatName(e.target.value)}
              placeholder={t.newCategoryPlaceholder}
              className="min-w-44 flex-1"
            />
            <Select
              value={catType}
              onValueChange={v => setCatType(v as typeof catType)}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EXPENSE">{t.expense}</SelectItem>
                <SelectItem value="INCOME">{t.income}</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="color"
              value={catColor}
              onChange={e => setCatColor(e.target.value)}
              className="h-9 w-12 p-1"
              title={t.color}
            />
            <Button onClick={submitCategory}>
              <Plus className="me-1.5 h-4 w-4" />
              {t.add}
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {categories.map((c: any) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: c.color || "#0f766e" }}
                  />
                  <span className="truncate font-medium">
                    {localizeCategoryName(c.name, lang)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    · {c.type === "INCOME" ? t.income : t.expense}
                  </span>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => onDeleteCategory(String(c.id))}
                  title={t.delete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <CreditCard className="h-4 w-4 text-primary" />
            <span>{t.paymentMethodsTitle}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              value={methodName}
              onChange={e => setMethodName(e.target.value)}
              placeholder={t.newPaymentMethodPlaceholder}
              className="min-w-44 flex-1"
            />
            <Button onClick={submitMethod}>
              <Plus className="me-1.5 h-4 w-4" />
              {t.add}
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {methods.map((m: any) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-sm"
              >
                <span className="truncate font-medium">
                  {localizePaymentMethod(m.name, lang)}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => onDeleteMethod(String(m.id))}
                  title={t.delete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
