import { useEffect, useState } from "react";
import { Loader2, Pause, Play, Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, formatShortDate, money, type Currency } from "@/lib/format";
import {
  localizeCategoryName,
  localizeFrequency,
  type Dictionary,
  type Language,
} from "@/lib/i18n";
import { EmptyState } from "./SharedPrimitives";

export function RecurringView({
  t,
  lang,
  data,
  currency,
  categories,
  onCreate,
  onToggle,
  onExecuteNow,
  onDelete,
  dueRecurringCount = 0,
  onRunAllDue,
  runningDue = false,
}: {
  t: Dictionary;
  lang: Language;
  data: any[];
  currency: Currency;
  categories: any[];
  onCreate: (input: {
    amount: number;
    currency: Currency;
    type: "INCOME" | "EXPENSE";
    frequency: "WEEKLY" | "MONTHLY" | "YEARLY";
    nextDate: Date;
    categoryId: string | null;
    note?: string;
  }) => void;
  onToggle: (id: string, active: boolean) => void;
  onExecuteNow: (id: string) => void;
  onDelete: (id: string) => void;
  dueRecurringCount?: number;
  onRunAllDue?: () => void;
  runningDue?: boolean;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [recCurrency, setRecCurrency] = useState<Currency>(currency);
  const [frequency, setFrequency] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">(
    "MONTHLY"
  );
  const [type, setType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [categoryId, setCategoryId] = useState("");
  const [nextDate, setNextDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  useEffect(() => {
    setRecCurrency(currency);
  }, [currency]);

  const filteredCats = categories.filter((c: any) => c.type === type);

  const submit = () => {
    if (!amount || Number(amount) <= 0) return;
    onCreate({
      amount: Number(amount),
      currency: recCurrency,
      type,
      frequency,
      nextDate: new Date(nextDate),
      categoryId: categoryId || null,
      note: note.trim() || undefined,
    });
    setAmount("");
    setNote("");
    setCategoryId("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.recurring}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {data.length} {t.recurring}
          </p>
        </div>

        {dueRecurringCount > 0 && onRunAllDue ? (
          <Button
            size="sm"
            onClick={onRunAllDue}
            disabled={runningDue}
            className="gap-1.5 self-start sm:self-auto"
          >
            {runningDue ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>
              {t.runAllDue} ({dueRecurringCount})
            </span>
          </Button>
        ) : null}
      </div>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder={t.amount}
            className="tabular-nums"
          />
          <Select
            value={recCurrency}
            onValueChange={v => setRecCurrency(v as Currency)}
          >
            <SelectTrigger>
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
          <Select
            value={type}
            onValueChange={v => {
              setType(v as typeof type);
              setCategoryId("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EXPENSE">{t.expense}</SelectItem>
              <SelectItem value="INCOME">{t.income}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={categoryId || "NONE"}
            onValueChange={v => setCategoryId(v === "NONE" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder={t.category} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">{t.uncategorized}</SelectItem>
              {filteredCats.map((c: any) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {localizeCategoryName(c.name, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder={t.note}
          />
          <Select
            value={frequency}
            onValueChange={v => setFrequency(v as typeof frequency)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="WEEKLY">{t.weekly}</SelectItem>
              <SelectItem value="MONTHLY">{t.monthly}</SelectItem>
              <SelectItem value="YEARLY">{t.yearly}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={nextDate}
            onChange={e => setNextDate(e.target.value)}
            className="tabular-nums"
          />
          <Button onClick={submit} className="whitespace-nowrap">
            <Plus className="me-1.5 h-4 w-4" />
            {t.add}
          </Button>
        </CardContent>
      </Card>

      {data.length ? (
        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardContent className="divide-y divide-border/70 p-4">
            {data.map((r: any) => (
              <div
                key={r.id}
                className={`flex flex-col justify-between gap-3 py-3 first:pt-1 last:pb-1 sm:flex-row sm:items-center ${
                  !r.active ? "opacity-60" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">
                      {r.note || t.recurring}
                    </p>
                    <span
                      className={`text-xs font-medium ${
                        r.active
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      · {r.active ? t.active : t.paused}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {r.type === "INCOME" ? t.income : t.expense} ·{" "}
                    {localizeFrequency(r.frequency, lang)} ·{" "}
                    {formatShortDate(r.nextDate, lang)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <strong
                    className={`me-2 text-sm font-bold tabular-nums ${
                      r.type === "INCOME"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {r.type === "INCOME" ? "+" : "−"}
                    {money(r.amount, r.currency, lang)}
                  </strong>

                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1 px-2.5 text-xs"
                    onClick={() => onExecuteNow(String(r.id))}
                    title={t.executeNow}
                  >
                    <Zap className="h-3.5 w-3.5 text-primary" />
                    <span className="hidden md:inline">{t.executeNow}</span>
                  </Button>

                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground"
                    onClick={() => onToggle(String(r.id), !r.active)}
                    title={r.active ? t.pause : t.resume}
                  >
                    {r.active ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </Button>

                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => onDelete(String(r.id))}
                    title={t.delete}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <EmptyState text={t.noData} />
      )}
    </div>
  );
}
