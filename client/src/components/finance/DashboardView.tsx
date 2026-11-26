import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Landmark,
  Loader2,
  Receipt,
  Sparkles,
  Target,
  WalletCards,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { money, type Currency } from "@/lib/format";
import { localizeAlert, type Dictionary, type Language } from "@/lib/i18n";
import { EmptyState, StatCard, TransactionRows } from "./SharedPrimitives";

export function DashboardView({
  t,
  lang,
  data,
  loading,
  pieData,
  currency,
  quickText,
  setQuickText,
  onSmartAdd,
  smartParsing,
  transactions,
  categoryMap,
  paymentMap,
  alerts,
  budgets,
  goals,
  onNavigate,
  onEditTransaction,
  onDeleteTransaction,
  onLoadSample,
  loadingSample,
  dueRecurringCount = 0,
  onRunAllDue,
  runningDue = false,
}: {
  t: Dictionary;
  lang: Language;
  data: any;
  loading: boolean;
  pieData: Array<{ name: string; value: number; fill: string }>;
  currency: Currency;
  quickText: string;
  setQuickText: (val: string) => void;
  onSmartAdd: () => void;
  smartParsing: boolean;
  transactions: any[];
  categoryMap: Map<string, { name: string; color?: string | null }>;
  paymentMap: Map<string, string>;
  alerts: Array<{
    type: string;
    message: string;
    ratio?: number;
    nextDate?: string | Date;
  }>;
  budgets: any[];
  goals: any[];
  onNavigate: (section: string) => void;
  onEditTransaction: (row: any) => void;
  onDeleteTransaction: (id: string) => void;
  onLoadSample?: () => void;
  loadingSample?: boolean;
  dueRecurringCount?: number;
  onRunAllDue?: () => void;
  runningDue?: boolean;
}) {
  const totalPie = pieData.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="space-y-6">
      {!loading && transactions.length === 0 && onLoadSample ? (
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-primary/25 bg-primary/5 p-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-foreground">{t.loadSampleTitle}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t.loadSampleDesc}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadSample}
            disabled={loadingSample}
            className="shrink-0 gap-2 rounded-xl border-primary/30 bg-background hover:bg-primary/10"
          >
            {loadingSample ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-primary" />
            )}
            <span>{t.loadSampleBtn}</span>
          </Button>
        </div>
      ) : null}

      {dueRecurringCount > 0 && onRunAllDue ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Bell className="h-4 w-4 shrink-0 text-primary" />
            <span className="font-semibold tabular-nums">
              {dueRecurringCount} {t.dueRecurringTitle}
            </span>
          </div>
          <Button
            size="sm"
            onClick={onRunAllDue}
            disabled={runningDue}
            className="h-8 shrink-0 gap-1.5 rounded-lg text-xs"
          >
            {runningDue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{t.runAllDue}</span>
          </Button>
        </div>
      ) : null}

      {alerts.length > 0 ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {alerts.slice(0, 3).map((rawAlert, index) => {
              const info = localizeAlert(rawAlert, lang);
              return (
                <div
                  key={`${rawAlert.type}-${index}`}
                  className="flex items-center gap-2 text-xs sm:text-sm"
                >
                  {info.severity === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : info.severity === "danger" || info.severity === "warning" ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <Bell className="h-4 w-4 shrink-0 text-primary" />
                  )}
                  <span className="font-semibold">{info.title}:</span>
                  <span className="text-muted-foreground">{info.detail}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-card p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{t.monthSummary}</p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight tabular-nums">
            {data ? money(data.balance, currency, lang) : "—"}
          </h2>
        </div>

        <form
          className="flex w-full max-w-xl gap-2"
          onSubmit={e => {
            e.preventDefault();
            onSmartAdd();
          }}
        >
          <Input
            value={quickText}
            onChange={e => setQuickText(e.target.value)}
            placeholder={t.quickPlaceholder}
            className="h-11 rounded-xl"
          />
          <Button
            type="submit"
            disabled={smartParsing}
            className="h-11 shrink-0 gap-2 rounded-xl whitespace-nowrap"
          >
            {smartParsing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{t.smartAdd}</span>
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="grid h-48 place-items-center rounded-xl border border-border/80 bg-card">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Landmark}
              label={t.balance}
              value={money(data?.balance ?? 0, currency, lang)}
              tone="primary"
              sublabel={t.thisMonth}
            />
            <StatCard
              icon={ArrowUpRight}
              label={t.income}
              value={money(data?.income ?? 0, currency, lang)}
              tone="green"
              sublabel={t.thisMonth}
            />
            <StatCard
              icon={ArrowDownLeft}
              label={t.expense}
              value={money(data?.expenses ?? 0, currency, lang)}
              tone="red"
              sublabel={t.thisMonth}
            />
            <StatCard
              icon={Receipt}
              label={t.today}
              value={money(data?.todayExpenses ?? 0, currency, lang)}
              tone="amber"
            />
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
            <Card className="rounded-xl border border-border/80 shadow-none">
              <CardHeader className="flex-row items-center justify-between pb-3">
                <CardTitle className="text-base font-bold">{t.recent}</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-primary hover:text-primary"
                  onClick={() => onNavigate("transactions")}
                >
                  {t.viewAll}
                </Button>
              </CardHeader>
              <CardContent>
                <TransactionRows
                  data={transactions.slice(0, 6)}
                  t={t}
                  lang={lang}
                  categoryMap={categoryMap}
                  paymentMap={paymentMap}
                  onEdit={onEditTransaction}
                  onDelete={onDeleteTransaction}
                />
              </CardContent>
            </Card>

            <Card className="rounded-xl border border-border/80 shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-bold">
                  {t.spendingByCategory}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {pieData.length ? (
                  <div className="space-y-4">
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={52}
                            outerRadius={82}
                            paddingAngle={3}
                          >
                            {pieData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.fill} />
                            ))}
                          </Pie>
                          <ChartTooltip
                            formatter={(v: number) => money(v, currency, lang)}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2 border-t border-border/70 pt-3">
                      {pieData.slice(0, 5).map((item, idx) => {
                        const pct =
                          totalPie > 0
                            ? ((item.value / totalPie) * 100).toFixed(0)
                            : "0";
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: item.fill }}
                              />
                              <span className="truncate">{item.name}</span>
                            </div>
                            <span className="shrink-0 font-medium tabular-nums text-muted-foreground">
                              {pct}% · {money(item.value, currency, lang)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <EmptyState text={t.noData} />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="rounded-xl border border-border/80 shadow-none">
              <CardHeader className="flex-row items-center justify-between pb-3">
                <div className="flex items-center gap-2">
                  <WalletCards className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base font-bold">
                    {t.activeBudgets}
                  </CardTitle>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-primary"
                  onClick={() => onNavigate("budgets")}
                >
                  {t.viewAll}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {budgets.length ? (
                  budgets.slice(0, 3).map((b: any) => {
                    const pct = Math.min(
                      100,
                      (Number(b.spent ?? 0) / Math.max(Number(b.amount), 1)) * 100
                    );
                    return (
                      <div key={b.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="truncate font-medium">{b.name}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {money(b.spent, currency, lang)} /{" "}
                            {money(b.amount, currency, lang)}
                          </span>
                        </div>
                        <Progress value={pct} />
                      </div>
                    );
                  })
                ) : (
                  <EmptyState text={t.noData} />
                )}
              </CardContent>
            </Card>

            <Card className="rounded-xl border border-border/80 shadow-none">
              <CardHeader className="flex-row items-center justify-between pb-3">
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base font-bold">{t.topGoal}</CardTitle>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-primary"
                  onClick={() => onNavigate("goals")}
                >
                  {t.viewAll}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {goals.length ? (
                  goals.slice(0, 3).map((g: any) => {
                    const pct = Math.min(
                      100,
                      (Number(g.currentAmount) /
                        Math.max(Number(g.targetAmount), 1)) *
                        100
                    );
                    return (
                      <div key={g.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="truncate font-medium">{g.name}</span>
                          <span className="text-xs font-semibold tabular-nums text-primary">
                            {pct.toFixed(0)}% ·{" "}
                            {money(g.currentAmount, g.currency, lang)} /{" "}
                            {money(g.targetAmount, g.currency, lang)}
                          </span>
                        </div>
                        <Progress value={pct} />
                      </div>
                    );
                  })
                ) : (
                  <EmptyState text={t.noData} />
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
