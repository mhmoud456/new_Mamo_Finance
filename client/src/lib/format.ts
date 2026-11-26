import type { Language } from "./i18n";

export const CURRENCIES = ["SYP", "USD", "EUR", "GBP", "TRY"] as const;
export type Currency = (typeof CURRENCIES)[number];

export function money(
  value: number | string | null | undefined,
  currency: string,
  lang: Language = "ar"
): string {
  const num = Number(value ?? 0);
  if (Number.isNaN(num)) return "—";
  const locale = lang === "en" ? "en-US" : "ar";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "SYP" ? 0 : 2,
    }).format(num);
  } catch {
    return `${num.toFixed(2)} ${currency}`;
  }
}

export function dateValue(date = new Date()): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function formatShortDate(
  input: string | Date,
  lang: Language = "ar"
): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(lang === "en" ? "en-US" : "ar-SY", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
