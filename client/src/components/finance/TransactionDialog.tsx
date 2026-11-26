import { useEffect } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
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
import { CURRENCIES, type Currency } from "@/lib/format";
import {
  localizeCategoryName,
  localizePaymentMethod,
  type Dictionary,
  type Language,
} from "@/lib/i18n";

export interface TransactionFormState {
  amount: string;
  type: "INCOME" | "EXPENSE";
  currency: Currency;
  categoryId: string;
  paymentMethodId: string;
  occurredAt: string;
  note: string;
}

export function TransactionDialog({
  t,
  lang,
  form,
  setForm,
  categories,
  methods,
  onClose,
  onSubmit,
  loading,
  editing,
}: {
  t: Dictionary;
  lang: Language;
  form: TransactionFormState;
  setForm: (next: TransactionFormState) => void;
  categories: any[];
  methods: any[];
  onClose: () => void;
  onSubmit: () => void;
  loading: boolean;
  editing: boolean;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="w-full max-w-lg"
      >
        <Card className="max-h-[92vh] w-full overflow-auto rounded-2xl border border-border bg-card shadow-xl">
          <CardHeader className="flex-row items-center justify-between border-b border-border/70 pb-4">
            <CardTitle className="text-lg">
              {editing ? t.editTransaction : t.newTransaction}
            </CardTitle>
            <Button size="icon" variant="ghost" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div>
              <Label className="text-xs text-muted-foreground">
                {t.income} / {t.expense}
              </Label>
              <Tabs
                value={form.type}
                onValueChange={v =>
                  setForm({
                    ...form,
                    type: v as "INCOME" | "EXPENSE",
                    categoryId: "",
                  })
                }
                className="mt-1.5"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="EXPENSE">{t.expense}</TabsTrigger>
                  <TabsTrigger value="INCOME">{t.income}</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="grid grid-cols-[1fr_115px] gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">{t.amount}</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value })}
                  className="mt-1.5 h-11 text-lg font-bold tabular-nums"
                  placeholder="0.00"
                  autoFocus
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">{t.currency}</Label>
                <Select
                  value={form.currency}
                  onValueChange={v => setForm({ ...form, currency: v as Currency })}
                >
                  <SelectTrigger className="mt-1.5 h-11 font-semibold">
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs text-muted-foreground">{t.category}</Label>
                <Select
                  value={form.categoryId}
                  onValueChange={v => setForm({ ...form, categoryId: v })}
                >
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder={t.category} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c: any) => (
                      <SelectItem value={String(c.id)} key={c.id}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{ backgroundColor: c.color || "#0f766e" }}
                          />
                          {localizeCategoryName(c.name, lang)}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground">
                  {t.paymentMethod}
                </Label>
                <Select
                  value={form.paymentMethodId}
                  onValueChange={v => setForm({ ...form, paymentMethodId: v })}
                >
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder={t.paymentMethod} />
                  </SelectTrigger>
                  <SelectContent>
                    {methods.map((m: any) => (
                      <SelectItem value={String(m.id)} key={m.id}>
                        {localizePaymentMethod(m.name, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">{t.date}</Label>
              <Input
                type="datetime-local"
                value={form.occurredAt}
                onChange={e => setForm({ ...form, occurredAt: e.target.value })}
                className="mt-1.5 tabular-nums"
              />
            </div>

            <div>
              <Label className="text-xs text-muted-foreground">{t.note}</Label>
              <Input
                value={form.note}
                onChange={e => setForm({ ...form, note: e.target.value })}
                className="mt-1.5"
                placeholder={
                  lang === "ar"
                    ? "مثال: قهوة الصباح أو فاتورة نت"
                    : "e.g., Morning coffee or internet bill"
                }
              />
            </div>

            <div className="flex gap-2 border-t border-border/70 pt-4">
              <Button className="flex-1" onClick={onSubmit} disabled={loading}>
                {loading ? "…" : t.save}
              </Button>
              <Button variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
