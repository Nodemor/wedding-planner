const lkr = new Intl.NumberFormat('en-LK', {
  style: 'currency',
  currency: 'LKR',
  maximumFractionDigits: 0,
});

/** Formats a rupee amount for display, e.g. 150000 -> "LKR 150,000" (exact symbol depends on ICU data). */
export function formatLKR(amount: number): string {
  return lkr.format(amount);
}
