export function formatPkr(paisa: number): string {
  const rupees = paisa / 100;
  const formatted = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(rupees));
  return `${rupees < 0 ? '-' : ''}PKR ${formatted}`;
}

export function rupeesToPaisa(value: string): number {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const amount = Number.parseFloat(cleaned || '0');
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100);
}

export function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
