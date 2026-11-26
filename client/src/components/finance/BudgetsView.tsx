import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CURRENCIES, money, type Currency } from "@/lib/format";
import { localizeCategoryName, type Dictionary, type Language } from "@/lib/i18n";
import { EmptyState } from "./SharedPrimitives";

export function BudgetsView({
  t,
  lang,
  data,
  currency,
  month,
  setMonth,
  categories,
  onCreate,
  onUpdate,
  onDelete,
  canCopyPrevMonth = false,
  onCopyPrevMonth,
  copyingPrev = false,
}: {
  t: Dictionary;
  lang: Language;
  data: any[];
  currency: Currency;
  month: string;
  setMonth: (m: string) => void;
  categories: any[];
  onCreate: (input: {
    name: string;
    amount: number;
    currency: Currency;
    month: string;
    categoryId: string | null;
  }) => void;
  onUpdate: (input: {
    id: string;
    name: string;
    amount: number;
    currency: Currency;
    month: string;
    categoryId: string | null;
  }) => void;
  onDelete: (id: string) => void;
  canCopyPrevMonth?: boolean;
  onCopyPrevMonth?: () => void;
  copyingPrev?: boolean;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [budgetCurrency, setBudgetCurrency] = useState<Currency>(currency);
  const [categoryId, setCategoryId] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editAmount, setEditAmount] = useState("");

  useEffect(() => {
    setBudgetCurrency(currency);
  }, [currency]);

  const expenseCategories = categories.filter((c: any) => c.type === "EXPENSE");

  const submit = () => {
    if (!name.trim() || !amount || Number(amount) <= 0) return;
    onCreate({
      name: name.trim(),
      amount: Number(amount),
      currency: budgetCurrency,
      month,
      categoryId: categoryId || null,
    });
    setName("");
    setAmount("");
    setCategoryId("");
  };

  const startEdit = (b: any) => {
    setEditingId(String(b.id));
    setEditName(b.name);
    setEditAmount(String(b.originalAmount ?? b.amount));
  };

  const saveEdit = (b: any) => {
    if (!editName.trim() || !editAmount || Number(editAmount) <= 0) return;
    onUpdate({
      id: String(b.id),
      name: editName.trim(),
      amount: Number(editAmount),
      currency: (b.originalCurrency ?? b.currency) as Currency,
      month: b.month,
      categoryId: b.categoryId ?? null,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.budgets}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {data.length} {t.budgets}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCopyPrevMonth && onCopyPrevMonth ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onCopyPrevMonth}
              disabled={copyingPrev}
              className="gap-1.5"
            >
              {copyingPrev ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{t.copyPrevMonth}</span>
            </Button>
          ) : null}
          <span className="text-xs text-muted-foreground">{t.month}:</span>
          <Input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value)}
            className="w-40 tabular-nums"
          />
        </div>
      </div>

      <Card className="rounded-xl border border-border/80 shadow-none">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_140px_110px_1fr_auto]">
          <Input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t.budgetName}
          />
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
            value={budgetCurrency}
            onValueChange={v => setBudgetCurrency(v as Currency)}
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
            value={categoryId || "ALL"}
            onValueChange={v => setCategoryId(v === "ALL" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue placeholder={t.overall} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t.overall}</SelectItem>
              {expenseCategories.map((c: any) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {localizeCategoryName(c.name, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={submit} className="whitespace-nowrap">
            <Plus className="me-1.5 h-4 w-4" />
            {t.add}
          </Button>
        </CardContent>
      </Card>

      {data.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((b: any) => {
            const limitNum = Number(b.amount);
            const spentNum = Number(b.spent ?? 0);
            const pct = limitNum > 0 ? Math.min(100, (spentNum / limitNum) * 100) : 0;
            const statusText =
              pct >= 100 ? t.exceeded : pct >= 80 ? t.nearLimit : t.onTrack;
            const statusClass =
              pct >= 100
                ? "text-rose-600 dark:text-rose-400"
                : pct >= 80
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400";
            const isEditing = editingId === String(b.id);

            return (
              <Card
                key={b.id}
                className="rounded-xl border border-border/80 shadow-none"
              >
                <CardContent className="p-5">
                  {isEditing ? (
                    <div className="space-y-3">
                      <Input
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                      />
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          value={editAmount}
                          onChange={e => setEditAmount(e.target.value)}
                          className="tabular-nums"
                        />
                        <Button size="icon" onClick={() => saveEdit(b)}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold">{b.name}</p>
                          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                            {money(spentNum, currency, lang)} /{" "}
                            {money(limitNum, currency, lang)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={`me-2 text-xs font-semibold tabular-nums ${statusClass}`}
                          >
                            {pct.toFixed(0)}% · {statusText}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground"
                            onClick={() => startEdit(b)}
                            title={t.edit}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => onDelete(String(b.id))}
                            title={t.delete}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <Progress value={pct} className="mt-4" />
                      <p className="mt-3 text-xs text-muted-foreground tabular-nums">
                        {t.remaining}: {money(b.remaining, currency, lang)}
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState text={t.noData} />
      )}
    </div>
  );
}
