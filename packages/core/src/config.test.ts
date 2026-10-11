import { describe, expect, it } from 'vitest';
import { Engine, createEngine } from './engine.ts';
import { DEVICES, homeFromConfig } from './home.ts';
import { autoLayout } from './layout.ts';
import { resolve } from './resolver.ts';
import { HomeConfig, type HomeDraft } from './schemas.ts';
import { DEMO_CONFIG, TEMPLATES } from './templates.ts';

const device = (id: string, room = 'living') => ({ id, name: id, kind: 'light' as const, room });
const base = (): HomeDraft => ({
  version: 1,
  name: 'Test',
  rooms: [{ id: 'living', name: 'Living', level: 0 }],
  devices: [device('light.a')],
});

describe('HomeConfig', () => {
  it('accepts every shipped template that has devices', () => {
    for (const t of TEMPLATES.filter((x) => x.home.devices.length))
      expect(HomeConfig.safeParse(t.home).success).toBe(true);
  });

  it('rejects bad ids, unknown rooms, duplicates and more than 40 devices', () => {
    expect(HomeConfig.safeParse({ ...base(), devices: [device('Bad Id')] }).success).toBe(false);
    expect(HomeConfig.safeParse({ ...base(), devices: [device('light.a', 'attic')] }).success).toBe(false);
    expect(HomeConfig.safeParse({ ...base(), devices: [device('light.a'), device('light.a')] }).success).toBe(false);
    expect(
      HomeConfig.safeParse({ ...base(), devices: Array.from({ length: 41 }, (_, i) => device(`light.l${i}`)) }).success,
    ).toBe(false);
    expect(
      HomeConfig.safeParse({
        ...base(),
        rooms: Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, name: 'R', level: 0 })),
      }).success,
    ).toBe(false);
    expect(HomeConfig.safeParse({ ...base(), devices: [] }).success).toBe(false);
  });

  it('keeps the demo apartment exactly as it was: 14 devices, same ids, protection and starting states', () => {
    expect(DEVICES).toHaveLength(14);
    expect(DEVICES.filter((d) => d.protected).map((d) => d.id)).toEqual(['plug.bs_grow', 'plug.bs_freezer']);
    expect(DEVICES.find((d) => d.id === 'plug.k_coffee')).toMatchObject({ caps: ['brew'], style: 'coffee' });
    expect(DEVICES.find((d) => d.id === 'lock.front')).toMatchObject({ initial: 'locked' });
    expect(DEVICES.every((d) => !('at' in d))).toBe(true);
  });

  it('places the demo apartment at the coordinates it always had', () => {
    const { rooms, pos } = autoLayout(DEMO_CONFIG);
    expect(rooms.find((r) => r.id === 'living')).toMatchObject({
      center: [-3, 0, -2],
      size: [5, 4],
      walls: ['back', 'left'],
    });
    expect(rooms.find((r) => r.id === 'basement')).toMatchObject({ center: [4, -2.4, 2.5] });
    expect(pos['plug.bs_grow']).toEqual([3.3, -2.4, 1.6]);
    expect(pos['light.k_strip']).toEqual([0.5, 0, 1.08]);
  });

  it('builds a home from a config that the resolver understands, including two-word rooms', async () => {
    const home = homeFromConfig({
      ...base(),
      rooms: [{ id: 'master_bedroom', name: 'Master bedroom', level: 0 }],
      devices: [
        { ...device('light.m1', 'master_bedroom'), name: 'Overhead' },
        { ...device('light.k1', 'master_bedroom'), name: 'Nightstand' },
      ],
    });
    expect(resolve(home.devices, 'master bedroom lights').targets).toHaveLength(2);
  });
});

describe('hot swap', () => {
  it('shows the new home in find, drops pending plans, and keeps old receipts verifiable', async () => {
    const e: Engine = await createEngine();
    const p = await e.plan({ action: 'off', target_text: 'bedroom lights' }, { room: 'bedroom' });
    await e.act(p.plan_id);
    const pending = await e.plan({ action: 'off', target_text: 'hallway lamp' }, {});
    e.setHome(homeFromConfig(TEMPLATES.find((t) => t.id === 'studio')!.home));
    expect(e.find().map((d) => d.id)).toContain('light.studio_ceiling');
    expect(e.find().map((d) => d.id)).not.toContain('light.hall_lamp');
    await expect(e.act(pending.plan_id)).rejects.toThrow();
    expect(await e.ledger.verify()).toMatchObject({ ok: true, count: 1 });
    const q = await e.plan({ action: 'off', target_text: 'studio lights' }, {});
    expect((await e.act(q.plan_id)).receipt.kind).toBe('action');
    expect(await e.ledger.verify()).toMatchObject({ ok: true, count: 2 });
  });

  it('observes changes only in the new home after a swap', async () => {
    const e = await createEngine();
    const old = e.home;
    e.setHome(homeFromConfig(base()));
    old.set('light.hall_lamp', 'off', { actor: 'unknown' });
    await e.ledger.idle();
    expect(e.ledger.items).toHaveLength(0);
    e.home.set('light.a', 'off', { actor: 'unknown' });
    await e.ledger.idle();
    expect(e.ledger.items).toHaveLength(1);
  });
});
