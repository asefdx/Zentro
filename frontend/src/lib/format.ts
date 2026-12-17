/** Formats a number as Bangladeshi Taka, e.g. ৳1,299 */
export function formatBDT(amount: number): string {
  return `৳${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(amount)}`;
}

export function discountPercent(price: number, compareAtPrice?: number): number {
  if (!compareAtPrice || compareAtPrice <= price) return 0;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

/**
 * Formats a money string from the API ("1150.50", "2361.00") as Taka.
 * Whole amounts show no decimals (৳2,361); amounts with paisa keep both digits (৳1,150.50),
 * so a total is never rounded to a different number than the one the server charged.
 */
export function formatMoney(value: string): string {
  const n = Number(value);
  const hasPaisa = Math.round(n * 100) % 100 !== 0;
  return `৳${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasPaisa ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n)}`;
}
