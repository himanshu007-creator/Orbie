import { scanGhosts } from './ghosts.ts';
import type { Answerability, Receipt } from './schemas.ts';

export function why(items: Receipt[], id: string, around: number, fact: (r: Receipt) => string, window = 600_000) {
  const near = items.filter((r) => r.changes.some((c) => c.id === id) && Math.abs(Date.parse(r.ts) - around) <= window);
  const answerability: Answerability = !near.length
    ? 'no_activity'
    : near.some((r) => r.evidence === 'A' || r.evidence === 'B')
      ? 'attributed'
      : near.some((r) => r.evidence === 'C')
        ? 'partial'
        : 'unknown';
  return { answerability, facts: near.map(fact), cycle: scanGhosts(items, 0).find((g) => g.id === id)?.cycle };
}
