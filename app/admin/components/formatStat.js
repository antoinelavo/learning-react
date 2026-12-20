// "-" for a missing value (still loading or the query failed).
export function formatStat(value) {
  if (value == null) return '-';
  return Number(value).toLocaleString();
}
