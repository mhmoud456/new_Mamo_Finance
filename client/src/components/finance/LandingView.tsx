import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Globe,
  Loader2,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Dictionary, Language } from "@/lib/i18n";
import { MamoLogo } from "./MamoLogo";
import { PrivacyDialog } from "./PrivacyDialog";

function GoogleBadgeIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.6 12 2.6 6.8 2.6 2.6 6.8 2.6 12s4.2 9.4 9.4 9.4c5.4 0 9-3.8 9-9.1 0-.6-.1-1.1-.2-2.1H12Z"
      />
      <path
        fill="#34A853"
        d="M3.7 7.6 6.9 10c.9-2.2 3-3.9 5.1-3.9 1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.6 12 2.6c-3.7 0-6.9 2.1-8.3 5Z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.4c2.5 0 4.7-.8 6.3-2.3l-3-2.5c-.8.6-1.9 1-3.3 1-2.5 0-4.6-1.7-5.3-4l-3.2 2.4c1.5 3.2 4.7 5.4 8.5 5.4Z"
      />
      <path
        fill="#4285F4"
        d="M20.8 10.2H12v3.9h5.4c-.3 1.4-1.2 2.5-2.1 3.1l3 2.5c1.8-1.6 2.7-4.1 2.7-7 0-.8-.1-1.6-.2-2.5Z"
      />
    </svg>
  );
}

export function LandingView({
  t,
  language,
  theme,
  onLanguage,
  onToggleTheme,
  onSignIn,
  signingIn,
}: {
  t: Dictionary;
  language: Language;
  theme: "light" | "dark";
  onLanguage: () => void;
  onToggleTheme: () => void;
  onSignIn: () => void;
  signingIn: boolean;
}) {
  const [showPrivacy, setShowPrivacy] = useState(false);
  const isAr = language === "ar";
  const ArrowIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground"
      dir={isAr ? "rtl" : "ltr"}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(ellipse_at_top,oklch(0.46_0.12_178_/_0.12),transparent_68%)]"
      />

      <header className="border-b border-border/70 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <MamoLogo size={40} />
            <div>
              <p className="font-bold leading-none tracking-tight">{t.appName}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t.appSub}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleTheme}
              title={theme === "light" ? t.dark : t.light}
              className="h-9 w-9"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>
            <Button variant="ghost" size="sm" onClick={onLanguage} className="gap-1.5">
              <Globe className="h-3.5 w-3.5" />
              <span>{t.english}</span>
            </Button>
            <Button
              size="sm"
              onClick={onSignIn}
              disabled={signingIn}
              className="gap-2 rounded-xl"
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GoogleBadgeIcon />
              )}
              <span className="hidden sm:inline">{t.signIn}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-14 lg:grid-cols-[1.08fr_.92fr] lg:py-20">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 text-xs font-semibold text-primary">
            <Cloud className="h-3.5 w-3.5" />
            <span>{t.slogan}</span>
          </div>

          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold leading-[1.14] tracking-tight sm:text-5xl lg:text-6xl">
            {isAr
              ? "مصروفاتك، ميزانياتك، وأهدافك في سحابة واحدة آمنة."
              : "Your spending, budgets, and goals in one private cloud ledger."}
          </h1>

          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            {isAr
              ? "تطبيق صرفتي يمنح كل مستخدم حساباً مستقلاً ومزامنة فورية بالليرة السورية والعملات الأجنبية، مع إدخال ذكي باللغة الطبيعية ومستشار مالي يقرأ أرقامك الحقيقية."
              : "Mamo Finance gives every account real-time cloud sync across SYP and international currencies, paired with smart natural-language entry and a grounded financial advisor."}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              className="h-12 gap-2.5 rounded-xl px-7 text-sm font-semibold shadow-sm"
              onClick={onSignIn}
              disabled={signingIn}
            >
              {signingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GoogleBadgeIcon />
              )}
              <span>{signingIn ? t.signingIn : t.signIn}</span>
              {!signingIn ? <ArrowIcon className="h-4 w-4" /> : null}
            </Button>
          </div>

          <div className="mt-12 grid gap-5 border-t border-border/70 pt-8 sm:grid-cols-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>{isAr ? "إدخال ومستشار ذكي" : "Smart Entry & Advisor"}</span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {isAr
                  ? "اكتب المصروف بجملة عادية وسنستخرج المبلغ والعملة والفئة تلقائياً."
                  : "Type expenses naturally to auto-extract amount, currency, and category."}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <TrendingUp className="h-4 w-4 text-primary" />
                <span>{isAr ? "عملات متعددة" : "Multi-Currency"}</span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {isAr
                  ? "تحويل متبادل بين SYP وUSD وEUR وGBP وTRY في أي وقت."
                  : "Cross-convert seamlessly between SYP, USD, EUR, GBP, and TRY."}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>{isAr ? "خصوصية ومزامنة" : "Private Cloud Sync"}</span>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                {isAr
                  ? "كل مستخدم معزول بالكامل بحسابه الخاص مع تنبيهات الميزانيات والأهداف."
                  : "Every user gets an isolated cloud ledger with budget alerts and goal tracking."}
              </p>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, delay: 0.08, ease: "easeOut" }}
        >
          <Card className="rounded-2xl border border-border/80 bg-card shadow-sm">
            <CardHeader className="border-b border-border/70 pb-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  {isAr ? "معاينة ملخص الشهر" : "Monthly Snapshot Preview"}
                </p>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {t.upToDate}
                </span>
              </div>
              <CardTitle className="mt-1 text-3xl font-bold tabular-nums">
                112,450 SYP
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border/70 bg-emerald-500/5 p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t.income}</span>
                    <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                  </div>
                  <strong className="mt-2 block text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    158,400 SYP
                  </strong>
                </div>
                <div className="rounded-xl border border-border/70 bg-rose-500/5 p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{t.expense}</span>
                    <ArrowDownLeft className="h-4 w-4 text-rose-600" />
                  </div>
                  <strong className="mt-2 block text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    45,950 SYP
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-border/70 p-4">
                <div className="mb-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {isAr ? "صندوق الطوارئ" : "Emergency Fund"}
                  </span>
                  <span className="font-semibold tabular-nums text-primary">68%</span>
                </div>
                <Progress value={68} />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-xs">
                <span className="text-muted-foreground">
                  {isAr ? "مثال إدخال ذكي:" : "Smart Entry Example:"}
                </span>
                <span className="font-medium text-foreground">
                  {isAr ? "25 دولار قهوة وغداء أمس" : "25 USD coffee & lunch yesterday"}
                </span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </main>

      <footer className="border-t border-border/60 py-5">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 text-xs text-muted-foreground">
          <span>
            {t.appName} — {t.slogan}
          </span>
          <button
            type="button"
            onClick={() => setShowPrivacy(true)}
            className="inline-flex items-center gap-1.5 font-medium text-foreground/80 underline-offset-4 transition hover:text-primary hover:underline"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t.privacyTerms}</span>
          </button>
        </div>
      </footer>

      <AnimatePresence>
        {showPrivacy && (
          <PrivacyDialog
            open={showPrivacy}
            lang={language}
            onClose={() => setShowPrivacy(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
