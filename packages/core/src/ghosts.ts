import type { Ghost, Receipt } from './schemas.ts';

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b),
    m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const cycleOf = (ts: number[]) => {
  if (ts.length < 4) return undefined;
  const d = ts.slice(1).map((t, i) => t - ts[i]!),
    m = median(d),
    mad = median(d.map((x) => Math.abs(x - m)));
  return mad / m < 0.15 ? { periodMin: Math.round(m / 60_000), confidence: +(1 - mad / m).toFixed(2) } : undefined;
};

export const scanGhosts = (items: Receipt[], since: number): Ghost[] =>
  [
    ...Map.groupBy(
      items.filter((r) => r.evidence === '?' && Date.parse(r.ts) >= since),
      (r) => r.changes[0]!.id,
    ),
  ].map(([id, rs]) => ({ id, count: rs.length, cycle: cycleOf(rs.map((r) => Date.parse(r.ts))) }));
