/** One percentage definition for charts, tables and every export format. */
export function rate(affected: number, total: number) {
  if (!Number.isFinite(affected) || !Number.isFinite(total) || total <= 0)
    return null;
  return affected / total;
}
export function rateDigits(value: number) {
  return value > 0 && value * 100 < 0.1 ? 4 : 2;
}
export function rateLabel(affected: number, total: number) {
  const value = rate(affected, total);
  if (value === null) return "Not applicable";
  if (value > 0 && value * 100 < 0.0001) return "<0.0001%";
  return `${(value * 100).toFixed(rateDigits(value))}%`;
}
export function rateNumberFormat(affected: number, total: number) {
  const value = rate(affected, total);
  if (value !== null && value > 0 && value * 100 < 0.0001) return '"<0.0001%"';
  return `0.${"0".repeat(value === null ? 2 : rateDigits(value))}%`;
}
