import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CONFIG, DEVICES } from '@receipts/core';
import type { CallInfo } from '../game/events.ts';
import { registerDevices } from '../ui/format.ts';
import { RULES, createDirector, targetsOf } from './director.ts';
import { applyConfig } from './layout.ts';
import { scene } from './store.ts';

const receipt = (excluded: { id: string; reason: string }[] = []) => ({
  kind: 'action',
  changes: [{ id: 'light.br_ceiling', from: 'on', to: 'off' }],
  excluded,
});
const act = (excluded?: { id: string; reason: string }[]) => ({
  name: 'home_act' as const,
  out: { receipt: receipt(excluded), collapsed: false },
});
const done = (c: ReturnType<typeof act>): CallInfo => ({ phase: 'done', ...c });
const beatOf = (c: ReturnType<typeof act>) => RULES.find((r) => r.when(c))?.beat(c);

registerDevices(DEVICES);
applyConfig(DEMO_CONFIG);
afterEach(() => vi.useRealTimers());

describe('camera director', () => {
  it('prefers the fenced device (with a dome) over the plain receipt printed in the same call', () => {
    expect(beatOf(act([{ id: 'plug.bs_grow', reason: 'protected' }]))).toMatchObject({
      device: 'plug.bs_grow',
      dome: true,
    });
    expect(beatOf(act())).toMatchObject({ device: 'light.br_ceiling', then: 'room' });
  });

  it('ignores a collapsed duplicate, which printed no new receipt', () => {
    const dup = { name: 'home_act' as const, out: { receipt: receipt(), collapsed: true } };
    expect(beatOf(dup)).toBeUndefined();
  });

  it('shakes on an unexplained why and holds on any other why', () => {
    const why = (answerability: string) => ({
      name: 'receipts_why' as const,
      out: { device_id: 'light.hall_lamp', answerability },
    });
    expect(beatOf(why('unknown') as never)).toMatchObject({ shake: true });
    expect(beatOf(why('attributed') as never)).toMatchObject({ then: 'stay' });
  });

  it('finds a ghost cycle and returns to the overview', () => {
    const scan = {
      name: 'ghosts_scan' as const,
      out: { ghosts: [{ id: 'light.hall_lamp', count: 8, cycle: { periodMin: 60 } }] },
    };
    expect(beatOf(scan as never)).toMatchObject({ cycle: { id: 'light.hall_lamp', periodMin: 60 }, then: 'overview' });
  });

  it('reads the devices a call touched', () => {
    expect(targetsOf(act())).toEqual(['light.br_ceiling']);
    expect(targetsOf({ name: 'home_plan', out: { targets: [{ id: 'a' }, { id: 'b' }] } } as never)).toEqual(['a', 'b']);
  });

  it('makes no automatic move for three seconds after the user moved the camera', () => {
    const director = createDirector({ calm: () => false });
    scene.set({ lastUserInput: performance.now() });
    const before = scene.get().shot.n;
    director.onCall(done(act()));
    expect(scene.get().shot.n).toBe(before);
  });

  it('flies when the user has been idle, and cuts instantly in Calm mode', () => {
    scene.set({ lastUserInput: performance.now() - 10_000 });
    const before = scene.get().shot.n;
    createDirector({ calm: () => true }).onCall(done(act()));
    expect(scene.get().shot.n).toBe(before + 1);
    expect(scene.get().shot.cut).toBe(true);
  });
});
