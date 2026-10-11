import type { Device, Hit, Power, Receipt, Verdict } from './schemas.ts';

export type Draft2 = { device: Device; to: Power }[];

// A dry run touched nothing, so it never counts as "already done" or as a toggle: arming live control right after a
// preview must let the same command through.
const within = (h: Receipt[], now: number, ms: number) =>
  h.filter((r) => r.kind !== 'observed' && !r.dry && now - Date.parse(r.ts) <= ms);
const sameChanges = (r: Receipt, p: Draft2) =>
  r.changes.length === p.length && p.every((c) => r.changes.some((x) => x.id === c.device.id && x.to === c.to));

const RULES: {
  id: string;
  verdict: Hit['verdict'];
  why: string;
  test: (p: Draft2, h: Receipt[], now: number) => boolean;
}[] = [
  {
    id: 'flapping',
    verdict: 'block',
    why: 'Toggled more than 3 times in a minute',
    test: (p, h, n) =>
      p.some((c) => within(h, n, 60_000).filter((r) => r.changes.some((x) => x.id === c.device.id)).length > 3),
  },
  {
    id: 'protected',
    verdict: 'confirm',
    why: 'Protected device',
    test: (p) => p.some((c) => c.device.protected && c.to === 'off'),
  },
  { id: 'unlock', verdict: 'confirm', why: 'Unlocking the door', test: (p) => p.some((c) => c.to === 'unlocked') },
  { id: 'blast', verdict: 'confirm', why: 'More than 5 devices', test: (p) => p.length > 5 },
  {
    id: 'duplicate',
    verdict: 'collapse',
    why: 'Same command moments ago',
    test: (p, h, n) => p.length > 0 && within(h, n, 10_000).some((r) => r.kind === 'action' && sameChanges(r, p)),
  },
];

export const evaluate = (p: Draft2, h: Receipt[], now: number): Hit[] =>
  RULES.filter((r) => r.test(p, h, now)).map(({ id, verdict, why }) => ({ id, verdict, why }));

export const verdictOf = (hits: Hit[]): Verdict =>
  (['block', 'confirm', 'collapse'] as const).find((v) => hits.some((h) => h.verdict === v)) ?? 'allow';
