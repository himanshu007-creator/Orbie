import { scanGhosts } from './ghosts.js';
export function why(items, id, around, fact, window = 600_000) {
  const near = items.filter((r) => r.changes.some((c) => c.id === id) && Math.abs(Date.parse(r.ts) - around) <= window);
  const answerability = !near.length
    ? 'no_activity'
    : near.some((r) => r.evidence === 'A' || r.evidence === 'B')
      ? 'attributed'
      : near.some((r) => r.evidence === 'C')
        ? 'partial'
        : 'unknown';
  return { answerability, facts: near.map(fact), cycle: scanGhosts(items, 0).find((g) => g.id === id)?.cycle };
}
