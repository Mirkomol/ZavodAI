export const CURRENCIES = ["UZS", "USD", "CNY", "RUB", "EUR", "TRY"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Valyutalar konvertatsiya qilinmaydi: har biri böyicha alohida yiğindi chiqariladi. */
export function totalsByCurrency(
  lines: { quantity: number; unitPrice: number | null; currency: Currency | null }[],
): { currency: Currency; total: number }[] {
  const totals = new Map<Currency, number>();
  for (const { quantity, unitPrice, currency } of lines) {
    if (unitPrice === null || !currency) continue;
    totals.set(currency, (totals.get(currency) ?? 0) + Math.round(quantity * unitPrice * 100));
  }
  return [...totals].map(([currency, cents]) => ({ currency, total: cents / 100 }));
}
