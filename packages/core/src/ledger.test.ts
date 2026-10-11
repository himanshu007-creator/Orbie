import { describe, expect, it } from 'vitest';
import { Clock } from './clock.ts';
import { Ledger, type Draft } from './ledger.ts';
import { memoryStorage } from './storage.ts';

const draft = (n: number): Draft => ({
  kind: 'action',
  actor: 'voice_agent',
  changes: [{ id: `light.${n}`, from: 'off', to: 'on' }],
  excluded: [],
  evidence: 'A',
});
const open = (store = memoryStorage()) => Ledger.open(store, new Clock(() => 0));

describe('ledger', () => {
  it('appends and verifies', async () => {
    const l = await open();
    await l.append(draft(1));
    await l.append(draft(2));
    expect(await l.verify()).toEqual({ ok: true, count: 2 });
  });

  it('detects a changed receipt at its id', async () => {
    const store = memoryStorage();
    const l = await open(store);
    for (let i = 0; i < 4; i++) await l.append(draft(i));
    const tampered = await open(store);
    tampered.items[2] = { ...tampered.items[2]!, evidence: 'C' };
    expect(await tampered.verify()).toEqual({ ok: false, at: '0003' });
  });

  it('keeps the chain valid under concurrent appends', async () => {
    const l = await open();
    await Promise.all(Array.from({ length: 25 }, (_, i) => l.append(draft(i))));
    expect(await l.verify()).toEqual({ ok: true, count: 25 });
    expect(l.items.map((r) => r.id)).toEqual(l.items.map((_, i) => String(i + 1).padStart(4, '0')));
  });

  it('reloads from storage and keeps chaining', async () => {
    const store = memoryStorage();
    await (await open(store)).append(draft(1));
    const again = await open(store);
    await again.append(draft(2));
    expect(await again.verify()).toEqual({ ok: true, count: 2 });
  });
});
