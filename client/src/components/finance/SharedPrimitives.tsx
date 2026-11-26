import { ArrowDownLeft, ArrowUpRight, ListFilter, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatShortDate, money } from "@/lib/format";
import {
  localizeCategoryName,
  localizePaymentMethod,
  type Dictionary,
  type Language,
} from "@/lib/i18n";

export function StatCard({
  icon: Icon,
  label,
  value,
  tone,
  sublabel,
}: {
  icon: any;
  label: string;
  value: string;
  tone: "primary" | "green" | "red" | "amber";
  sublabel?: string;
}) {
  const toneClass =
    tone === "green"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : tone === "red"
        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
        : tone === "amber"
          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
          : "bg-primary/10 text-primary";

  return (
    <Card className="rounded-xl border border-border/80 bg-card shadow-none transition-colors hover:border-primary/30">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <div className={`grid h-9 w-9 place-items-center rounded-lg ${toneClass}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        {sublabel ? (
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">{sublabel}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="grid min-h-36 place-items-center rounded-xl border border-dashed border-border/80 p-6 text-center text-sm text-muted-foreground">
      <div>
        <ListFilter className="mx-auto mb-2 h-7 w-7 opacity-40" />
        <p>{text}</p>
      </div>
    </div>
  );
}

export function TransactionRows({
  data,
  t,
  lang,
  categoryMap,
  paymentMap,
  onEdit,
  onDelete,
}: {
  data: any[];
  t: Dictionary;
  lang: Language;
  categoryMap: Map<string, { name: string; color?: string | null }>;
  paymentMap?: Map<string, string>;
  onEdit?: (row: any) => void;
  onDelete?: (id: string) => void;
}) {
  if (!data.length) return <EmptyState text={t.noData} />;

  return (
    <div className="divide-y divide-border/70">
      {data.map((row: any) => {
        const cat = row.categoryId ? categoryMap.get(String(row.categoryId)) : undefined;
        const catLabel = cat ? localizeCategoryName(cat.name, lang) : t.uncategorized;
        const payName =
          row.paymentMethodId && paymentMap
            ? paymentMap.get(String(row.paymentMethodId))
            : undefined;
        const payLabel = payName ? localizePaymentMethod(payName, lang) : undefined;
        const isConverted =
          row.originalCurrency &&
          row.originalAmount &&
          row.originalCurrency !== row.currency;
        const unconverted =
          row.convertedAmount === null &&
          row.originalCurrency &&
          row.originalCurrency !== row.currency;

        return (
          <div
            key={row.id}
            className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors first:pt-1 last:pb-1 hover:bg-muted/30"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                  row.type === "INCOME"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                }`}
              >
                {row.type === "INCOME" ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <ArrowDownLeft className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {row.note || catLabel}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    {cat?.color ? (
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                    ) : null}
                    {catLabel}
                  </span>
                  {payLabel ? (
                    <>
                      <span>·</span>
                      <span>{payLabel}</span>
                    </>
                  ) : null}
                  <span>·</span>
                  <span className="tabular-nums">
                    {formatShortDate(row.occurredAt, lang)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <div className="text-end">
                <strong
                  className={`block text-sm font-semibold tabular-nums ${
                    row.type === "INCOME"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {row.type === "INCOME" ? "+" : "−"}
                  {money(row.amount, row.currency, lang)}
                </strong>
                {isConverted && !unconverted ? (
                  <span className="block text-[11px] text-muted-foreground tabular-nums">
                    {money(row.originalAmount, row.originalCurrency, lang)}
                  </span>
                ) : null}
              </div>

              {onEdit ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => onEdit(row)}
                  title={t.edit}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              ) : null}
              {onDelete ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(String(row.id))}
                  title={t.delete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
