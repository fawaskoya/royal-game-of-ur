// Shared track squares use one-based route coordinates. Only distinct,
// unprotected targets count. A single roll cannot hit two distances.
export function captureOdds(target: number, opponents: readonly number[]) {
  if (!Number.isInteger(target) || target < 5 || target > 12 || target === 8) return 0;
  const ways = [0, 4, 6, 4, 1];
  return (
    [...new Set(opponents)].reduce(
      (total, p) => total + (Number.isInteger(p) && p >= 1 ? (ways[target - p] ?? 0) : 0),
      0,
    ) / 16
  );
}
