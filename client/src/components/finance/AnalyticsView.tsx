import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  BarChart3,
  Loader2,
  Receipt,
  RefreshCw,
  Sparkles,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  answerQuestionWithServerAI,
  fetchTipsWithServerAI,
} from "@/lib/firestoreFinance";
import { formatShortDate, money, type Currency } from "@/lib/format";
import {
  ar,
  en,
  localizeCategoryName,
  type Dictionary,
  type Language,
} from "@/lib/i18n";
import { EmptyState, StatCard } from "./SharedPrimitives";

export function AnalyticsView({
  t,
  lang,
  pieData,
  data,
  advanced,
  currency,
  categoryMap,
  aiSummaryContext,
}: {
  t: Dictionary;
  lang: Language;
  pieData: Array<{ name: string; value: number; fill: string }>;
  data: any;
  advanced: any;
  currency: Currency;
  categoryMap: Map<string, { name: string; color?: string | null }>;
  aiSummaryContext: any;
}) {
  const [question, setQuestion] = useState(t.suggestedQuestions[0]);
  const [answerText, setAnswerText] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const [tips, setTips] = useState<
    Array<{ type: string; title: string; message: string }>
  >([]);
  const [tipsLoading, setTipsLoading] = useState(false);
  const [tipsError, setTipsError] = useState<string | null>(null);

  useEffect(() => {
    setQuestion(prev =>
      prev === ar.suggestedQuestions[0] || prev === en.suggestedQuestions[0]
        ? t.suggestedQuestions[0]
        : prev
    );
  }, [t.suggestedQuestions]);

  const loadTips = useCallback(async () => {
    setTipsLoading(true);
    setTipsError(null);
    try {
      const res = await fetchTipsWithServerAI({
        language: lang,
        summaryContext: aiSummaryContext,
      });
      setTips(res.tips ?? []);
    } catch (err: any) {
      setTipsError(err?.message || "Failed to load insights");
    } finally {
      setTipsLoading(false);
    }
  }, [lang, aiSummaryContext]);

  useEffect(() => {
    void loadTips();
    // Re-run cleanly when language, currency, or transaction volume changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, currency, aiSummaryContext.transactionCount]);

  const ask = async (q?: string) => {
    const nextQ = (q ?? question).trim();
    if (q) setQuestion(q);
    if (!nextQ || asking) return;
    setAsking(true);
    setAnswerError(null);
    try {
      const res = await answerQuestionWithServerAI({
        question: nextQ,
        language: lang,
        summaryContext: aiSummaryContext,
      });
      setAnswerText(res.answer);
    } catch (err: any) {
      setAnswerError(err?.message || "AI request failed");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t.analytics}</h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <Sparkles className="h-4 w-4 text-primary" />
              <span>{t.askMoney}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form
              className="flex gap-2"
              onSubmit={e => {
                e.preventDefault();
                void ask();
              }}
            >
              <Input
                value={question}
                onChange={e => setQuestion(e.target.value)}
                placeholder={t.askPlaceholder}
              />
              <Button
                type="submit"
                disabled={asking}
                className="shrink-0 whitespace-nowrap"
              >
                {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : t.answer}
              </Button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {t.suggestedQuestions.map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void ask(q)}
                  className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                >
                  {q}
                </button>
              ))}
            </div>

            {answerError ? (
              <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                {answerError}
              </p>
            ) : answerText ? (
              <div className="rounded-xl border border-border/70 bg-muted/40 p-4 text-sm leading-7">
                {answerText}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base font-bold">{t.tips}</CardTitle>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-muted-foreground"
              onClick={() => void loadTips()}
              disabled={tipsLoading}
              title={lang === "ar" ? "تحديث الرؤى" : "Refresh insights"}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${tipsLoading ? "animate-spin" : ""}`}
              />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {tipsLoading ? (
              <div className="grid h-24 place-items-center">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : tipsError ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                {tipsError}
              </p>
            ) : tips.length ? (
              tips.map((tip, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-border/70 bg-muted/30 p-3 text-sm"
                >
                  {tip.title ? (
                    <p className="mb-1 text-xs font-bold text-primary">
                      {tip.title}
                    </p>
                  ) : null}
                  <p className="leading-6 text-foreground/90">{tip.message}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">{t.noData}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Receipt}
          label={t.average}
          value={money(advanced?.averageDailySpending ?? 0, currency, lang)}
          tone="amber"
        />
        <StatCard
          icon={Target}
          label={t.savingsRate}
          value={`${(advanced?.savingsRate ?? 0).toFixed(1)}%`}
          tone="green"
        />
        <StatCard
          icon={ArrowDownLeft}
          label={t.largestExpense}
          value={
            advanced?.largestExpenses?.[0]
              ? money(
                  advanced.largestExpenses[0].amount,
                  advanced.largestExpenses[0].currency,
                  lang
                )
              : "—"
          }
          tone="red"
        />
        <StatCard
          icon={BarChart3}
          label={t.trackedDays}
          value={String(advanced?.spendingOverTime?.length ?? 0)}
          tone="primary"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-bold">{t.overTime}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {advanced?.spendingOverTime?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={advanced.spendingOverTime}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.35} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <ChartTooltip
                    formatter={(v: number) => money(v, currency, lang)}
                  />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text={t.noData} />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-bold">{t.comparison}</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {advanced?.monthlyComparison?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={advanced.monthlyComparison}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.35} />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <ChartTooltip
                    formatter={(v: number) => money(v, currency, lang)}
                  />
                  <Bar
                    dataKey="income"
                    name={t.income}
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name={t.expense}
                    fill="#e11d48"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text={t.noData} />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-bold">
              {t.spendingByCategory}
            </CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            {pieData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={62}
                    outerRadius={100}
                    paddingAngle={2}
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
            ) : (
              <EmptyState text={t.noData} />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-border/80 shadow-none">
          <CardHeader>
            <CardTitle className="text-base font-bold">{t.topExpenses}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {advanced?.largestExpenses?.length ? (
              <div className="divide-y divide-border/70">
                {advanced.largestExpenses.map((item: any) => {
                  const cat = item.categoryId
                    ? categoryMap.get(String(item.categoryId))
                    : undefined;
                  const catName = cat
                    ? localizeCategoryName(cat.name, lang)
                    : t.uncategorized;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-2.5 text-sm first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {item.note || catName}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {catName} · {formatShortDate(item.occurredAt, lang)}
                        </p>
                      </div>
                      <strong className="shrink-0 font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {money(item.amount, item.currency, lang)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState text={t.noData} />
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-border/70 pt-3">
              <div className="rounded-lg bg-emerald-500/8 p-3">
                <p className="text-xs text-muted-foreground">{t.income}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {money(data?.income ?? 0, currency, lang)}
                </p>
              </div>
              <div className="rounded-lg bg-rose-500/8 p-3">
                <p className="text-xs text-muted-foreground">{t.expense}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-rose-600 dark:text-rose-400">
                  {money(data?.expenses ?? 0, currency, lang)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
