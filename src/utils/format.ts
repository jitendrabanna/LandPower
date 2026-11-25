const rupeeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
});
/** Format integer paise without floating-point division or losing fractional rupee digits. */
export function money(value: number): string {
  if (!Number.isSafeInteger(value)) throw new RangeError('Expected integer paise.');
  const amount = BigInt(value < 0 ? -value : value);
  const fraction = amount % 100n;
  return `${value < 0 ? '-' : ''}${rupeeFormatter.format(amount / 100n)}${fraction ? `.${String(fraction).padStart(2, '0')}` : ''}`;
}
export const dateText = (iso: string): string => new Intl.DateTimeFormat('en-IN', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
}).format(new Date(iso));
export const timeText = (iso: string): string => new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata',
}).format(new Date(iso));
