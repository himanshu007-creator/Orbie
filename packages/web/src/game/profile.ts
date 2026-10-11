import { kv } from '../client/idb.ts';
import { createStore, type Store } from '../state/store.ts';
import type { Bus, GameEvent } from './events.ts';
import { ACHIEVEMENTS, CASES, juiceFor, rankFor, xpFor, type Juice } from './tables.ts';

export interface Profile {
  xp: number;
  stamps: string[];
  /** Steps done per case id. */
  cases: Record<string, number>;
  /** Events already paid out, so "once each" holds across reloads. */
  earned: string[];
}

const KEY = 'receipts.profile.v1';
const EMPTY: Profile = { xp: 0, stamps: [], cases: {}, earned: [] };

// Progress lives in IndexedDB (hydrated at boot), so it survives reloads on the hosted demo too.
const load = (): Profile => ({ ...EMPTY, ...kv.get<Partial<Profile>>(KEY) });
const save = (p: Profile) => kv.set(KEY, p);

export interface Unlocked {
  label: string;
  xp: number;
  stamp?: string;
}
export interface GameHooks {
  juice(j: Juice): void;
  /** A real achievement: the full-screen flash. Bench levels only toast, since nine can clear at once. */
  unlock(a: Unlocked): void;
  toast(text: string): void;
  rankUp(name: string): void;
}

export function createGame(bus: Bus, hooks: GameHooks): Store<Profile> {
  const store = createStore<Profile>(load());

  const award = (event: GameEvent) => {
    const p = store.get();
    if (p.earned.includes(event)) return;
    const ach = ACHIEVEMENTS.find((a) => a.on === event);
    const xp = xpFor(event);
    if (!ach && !xp) return;
    const before = rankFor(p.xp).index;
    const next = {
      ...p,
      xp: p.xp + xp,
      earned: [...p.earned, event],
      stamps: ach?.stamp && !p.stamps.includes(ach.stamp) ? [...p.stamps, ach.stamp] : p.stamps,
    };
    store.set(next);
    if (ach) hooks.unlock({ label: ach.label, xp, stamp: ach.stamp });
    else hooks.toast(`+${xp} XP · Bench level ${event.slice(6)} cleared`);
    if (rankFor(next.xp).index > before) hooks.rankUp(rankFor(next.xp).rank.name);
  };

  // A case advances only when the event matches its next step, so steps happen in the order the story tells them.
  const advance = (event: GameEvent) => {
    const { cases } = store.get();
    const current = CASES.find((c) => (cases[c.id] ?? 0) < c.steps.length);
    if (!current || current.steps[cases[current.id] ?? 0]?.on !== event) return;
    const done = (cases[current.id] ?? 0) + 1;
    store.set((s) => ({ cases: { ...s.cases, [current.id]: done } }));
    if (done === current.steps.length) bus.publish(`case:${current.id}`);
  };

  bus.subscribe((event) => {
    const juice = juiceFor(event);
    if (juice) hooks.juice(juice);
    award(event);
    advance(event);
    save(store.get());
  });
  return store;
}
