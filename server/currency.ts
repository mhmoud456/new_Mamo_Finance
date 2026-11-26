export const BASE_CURRENCY = "SYP" as const;
export const DEFAULT_USD_TO_SYP_RATE = 132;
export const DEFAULT_EXCHANGE_RATES = {
  USD: 132,
  EUR: 142,
  GBP: 168,
  TRY: 3.8,
} as const;

export interface CustomExchangeRates {
  eurToSypRate?: number;
  gbpToSypRate?: number;
  tryToSypRate?: number;
}

export function convertToBaseCurrency(
  amount: number,
  currency: string,
  usdToSypRate: number,
  customRates?: CustomExchangeRates
) {
  if (currency === BASE_CURRENCY) return amount;
  if (currency === "USD") return amount * usdToSypRate;
  if (customRates) {
    if (currency === "EUR" && customRates.eurToSypRate && customRates.eurToSypRate > 0) {
      return amount * customRates.eurToSypRate;
    }
    if (currency === "GBP" && customRates.gbpToSypRate && customRates.gbpToSypRate > 0) {
      return amount * customRates.gbpToSypRate;
    }
    if (currency === "TRY" && customRates.tryToSypRate && customRates.tryToSypRate > 0) {
      return amount * customRates.tryToSypRate;
    }
  }
  return null;
}

export function supportsBaseConversion(
  currency: string,
  customRates?: CustomExchangeRates
) {
  if (currency === BASE_CURRENCY || currency === "USD") return true;
  if (!customRates) return false;
  if (currency === "EUR") return Boolean(customRates.eurToSypRate && customRates.eurToSypRate > 0);
  if (currency === "GBP") return Boolean(customRates.gbpToSypRate && customRates.gbpToSypRate > 0);
  if (currency === "TRY") return Boolean(customRates.tryToSypRate && customRates.tryToSypRate > 0);
  return false;
}
