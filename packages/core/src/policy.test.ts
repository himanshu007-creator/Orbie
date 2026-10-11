import { describe, expect, it } from 'vitest';
import { DEVICES } from './home.ts';
import { evaluate, verdictOf, type Draft2 } from './policy.ts';
import type { Receipt } from './schemas.ts';

const dev = (id: string) => DEVICES.find((d) => d.id === id)!;
const NOW = Date.UTC(2026, 9, 12);
const past = (
  ms: number,
  id = 'light.hall_lamp',
  to: 'on' | 'off' = 'off',
  kind: Receipt['kind'] = 'action',
): Receipt => ({
  id: '0001',
  ts: new Date(NOW - ms).toISOString(),
  kind,
  actor: 'voice_agent',
  changes: [{ id, from: 'on', to }],
  excluded: [],
  evidence: 'A',
  prev: '',
  hash: '',
});
const plan = (id: string, to: 'on' | 'off' | 'unlocked' = 'off'): Draft2 => [{ device: dev(id), to }];
const fired = (p: Draft2, h: Receipt[] = []) => evaluate(p, h, NOW).map((x) => x.id);

describe('policy', () => {
  it('fires protected only for protected devices going off', () => {
    expect(fired(plan('plug.bs_grow'))).toEqual(['protected']);
    expect(fired(plan('plug.bs_grow', 'on'))).toEqual([]);
  });
  it('fires unlock only for unlocking', () => {
    expect(fired(plan('lock.front', 'unlocked'))).toEqual(['unlock']);
  });
  it('fires blast above five devices', () => {
    expect(fired(DEVICES.slice(0, 6).map((device) => ({ device, to: 'off' as const })))).toEqual(['blast']);
    expect(fired(DEVICES.slice(0, 5).map((device) => ({ device, to: 'off' as const })))).toEqual([]);
  });
  it('fires flapping on the fourth toggle in a minute', () => {
    const recent = (n: number) =>
      Array.from({ length: n }, (_, i) => past(1000 * (i + 15), 'light.hall_lamp', i % 2 ? 'on' : 'off'));
    expect(fired(plan('light.hall_lamp'), recent(3))).toEqual([]);
    expect(fired(plan('light.hall_lamp', 'on'), recent(4))).toEqual(['flapping']);
  });
  it('fires duplicate for the same command moments ago, ignoring observed receipts', () => {
    expect(fired(plan('light.hall_lamp'), [past(3000)])).toEqual(['duplicate']);
    expect(fired(plan('light.hall_lamp'), [past(3000, 'light.hall_lamp', 'off', 'observed')])).toEqual([]);
    expect(fired(plan('light.hall_lamp'), [past(30_000)])).toEqual([]);
  });
  it('ranks block above confirm above collapse', () => {
    expect(verdictOf([])).toBe('allow');
    expect(
      verdictOf([
        { id: 'a', verdict: 'collapse', why: '' },
        { id: 'b', verdict: 'confirm', why: '' },
      ]),
    ).toBe('confirm');
    expect(
      verdictOf([
        { id: 'a', verdict: 'confirm', why: '' },
        { id: 'b', verdict: 'block', why: '' },
      ]),
    ).toBe('block');
  });
});
