import { useEffect } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Language } from "@/lib/i18n";

export function PrivacyDialog({
  open,
  lang,
  onClose,
}: {
  open: boolean;
  lang: Language;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAr = lang === "ar";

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
        <Card className="max-h-[88vh] overflow-auto rounded-2xl border border-border bg-card shadow-xl">
          <CardHeader className="flex-row items-center justify-between border-b border-border/70 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-base font-bold">
                {isAr
                  ? "سياسة الخصوصية وشروط الاستخدام"
                  : "Privacy Policy & Terms of Use"}
              </CardTitle>
            </div>
            <Button size="icon" variant="ghost" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent className="space-y-4 pt-5 text-sm leading-7 text-muted-foreground">
            <div>
              <h3 className="font-bold text-foreground">
                {isAr ? "١. ملكية البيانات وعزلها" : "1. Data Ownership & Isolation"}
              </h3>
              <p>
                {isAr
                  ? "جميع معاملاتك المالية وميزانياتك وأهدافك محفوظة في مساحة سحابية معزولة خاصة بحساب Google الخاص بك. لا يمكن لأي مستخدم آخر الاطلاع على بياناتك أو تعديلها."
                  : "All transactions, budgets, and goals are stored in an isolated cloud space tied strictly to your Google account. No other user can view or modify your records."}
              </p>
            </div>

            <div>
              <h3 className="font-bold text-foreground">
                {isAr ? "٢. استخدام الميزات الذكية" : "2. Smart Assistant Usage"}
              </h3>
              <p>
                {isAr
                  ? "عند استخدام الإضافة الذكية أو المستشار المالي، تُرسل خلاصة محدودة لأرقامك فقط عبر اتصال محمي بالهوية لتقديم النصيحة أو تصنيف العملية، دون مشاركة بريدك الشخصي أو بيع أي بيانات."
                  : "When using Smart Entry or the Financial Advisor, only a scoped summary of your figures is sent over an authenticated connection to parse entries or generate tips, without sharing or selling personal data."}
              </p>
            </div>

            <div>
              <h3 className="font-bold text-foreground">
                {isAr ? "٣. التحكم والتصدير" : "3. Control & Portability"}
              </h3>
              <p>
                {isAr
                  ? "يمكنك تصدير كامل معاملاتك في أي وقت بصيغة CSV أو JSON، كما يمكنك حذف أي سجل أو فئة أو هدف بشكل فوري ونهائي من داخل التطبيق."
                  : "You can export your transactions at any time in CSV or JSON format, and permanently delete any entry, category, budget, or goal directly inside the app."}
              </p>
            </div>

            <div>
              <h3 className="font-bold text-foreground">
                {isAr ? "٤. إخلاء المسؤولية المالية" : "4. Financial Disclaimer"}
              </h3>
              <p>
                {isAr
                  ? "التطبيق أداة تنظيم ومتابعة مالية شخصية، والنصائح المعروضة استرشادية لدعم قراراتك ولا تُعد استشارة استثمارية أو مصرفية رسمية."
                  : "This application is a personal finance tracking tool. Insights provided are informational and do not constitute formal banking or investment advice."}
              </p>
            </div>

            <div className="border-t border-border/70 pt-3">
              <Button className="w-full" onClick={onClose}>
                {isAr ? "فهمت" : "Got it"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}
