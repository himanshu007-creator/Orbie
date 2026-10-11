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

// Browser storage can be missing or throw (private windows), so the game must work without it.
const load = (): Profile => {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return EMPTY;
  }
};
const save = (p: Profile) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* progress just will not persist */
  }
};

export interface GameHooks {
  juice(j: Juice): void;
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
    hooks.toast(
      `${xp ? `+${xp} XP · ` : ''}${ach?.label ?? `Bench level ${event.slice(6)} cleared`}${ach?.stamp ? ` · stamp: ${ach.stamp}` : ''}`,
    );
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
