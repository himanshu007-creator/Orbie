import { scanGhosts } from './ghosts.ts';
import type { Answerability, Power, Receipt } from './schemas.ts';

export function why(
  items: Receipt[],
  id: string,
  around: number,
  fact: (r: Receipt) => string,
  window = 600_000,
  claim?: Power,
) {
  const touches = items.filter((r) => r.changes.some((c) => c.id === id) && !r.dry);
  const near = touches.filter((r) => Math.abs(Date.parse(r.ts) - around) <= window);
  const answerability: Answerability = !near.length
    ? 'no_activity'
    : near.some((r) => r.evidence === 'A' || r.evidence === 'B')
      ? 'attributed'
      : near.some((r) => r.evidence === 'C')
        ? 'partial'
        : 'unknown';
  // The person may be asking about something that never happened ("why did it turn on?" when the record shows it
  // turning off). The answer says so instead of explaining a change nobody recorded.
  const seen = near.flatMap((r) => r.changes.filter((c) => c.id === id).map((c) => c.to));
  const last = touches.at(-1);
  return {
    answerability,
    facts: near.map(fact),
    cycle: scanGhosts(items, 0).find((g) => g.id === id)?.cycle,
    contradicted: claim && seen.length && !seen.includes(claim) ? seen.at(-1) : undefined,
    /** The newest thing on record for this device when nothing is recent, so "no record" is never a dead end. */
    earlier: near.length || !last ? undefined : fact(last),
  };
}
