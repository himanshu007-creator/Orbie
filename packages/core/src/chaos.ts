import type { Clock } from './clock.ts';
import type { Engine } from './engine.ts';
import type { HomeLike } from './home.ts';

// Seeded so the bench and the demo replay identical timelines.
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const flip = (home: HomeLike, id: string) => (home.state.get(id) === 'on' ? 'off' : 'on');

export interface PhantomPlot {
  id: string;
  periodMin: number;
  count: number;
  jitterMin: number;
}

/** A device that toggles itself on a rhythm, with an unknown source. Everything haunted is a preset of this. */
export function phantom(
  home: HomeLike,
  clock: Clock,
  { id, periodMin, count, jitterMin }: PhantomPlot,
  random = rng(7),
) {
  for (let i = 0; i < count; i++) {
    if (i) clock.advance((periodMin + (random() * 2 - 1) * jitterMin) * 60_000);
    home.set(id, flip(home, id), { actor: 'unknown' });
  }
}

export const hourlyPhantom = (home: HomeLike, clock: Clock, id: string, random?: () => number) =>
  phantom(home, clock, { id, periodMin: 60, count: 8, jitterMin: 2 }, random);

export const automation = (home: HomeLike, id: string, ref: string) =>
  home.set(id, flip(home, id), { actor: 'automation', ref });

export const manual = (home: HomeLike, id: string) => home.set(id, flip(home, id), { actor: 'manual' });

// Three identical commands in a row: the policy should collapse them into one receipt.
export async function duplicateCommand(engine: Engine) {
  for (let i = 0; i < 3; i++) {
    const plan = await engine.plan({ action: 'off', target_text: 'bedroom lights' }, { room: 'bedroom' });
    await engine.act(plan.plan_id, plan.confirm_token);
  }
}

export const CHAOS = {
  hourly_phantom: (e: Engine) => hourlyPhantom(e.home, e.clock, 'light.hall_lamp'),
  automation: (e: Engine) => automation(e.home, 'light.lr_lamp', 'routine: evening scene'),
  manual: (e: Engine) => manual(e.home, 'light.br_bedside'),
  duplicate: duplicateCommand,
  reset: (e: Engine) => e.reset(),
};
export type ChaosName = keyof typeof CHAOS;
export const runChaos = async (engine: Engine, name: string) => {
  if (!(name in CHAOS)) throw new Error(`Unknown chaos "${name}"; use one of ${Object.keys(CHAOS).join(', ')}`);
  await CHAOS[name as ChaosName](engine);
  await engine.ledger.idle();
};
