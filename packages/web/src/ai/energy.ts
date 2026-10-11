import { createStore } from '../state/store.ts';

export const TOKENS_PER_MINUTE = 6000;
const LOW = 0.15;

export interface Energy {
  remainingTokens?: number;
  resetMs?: number;
}
interface EnergyState {
  remaining: number;
  /** When the per-minute allowance refills (ms since epoch). */
  resetAt: number;
  used: { at: number; n: number }[];
}

export const energy = createStore<EnergyState>({ remaining: TOKENS_PER_MINUTE, resetAt: 0, used: [] });

/** Prefer Groq's own header numbers; otherwise count the tokens this browser has spent in the last minute. */
export function noteEnergy(e: Energy | undefined, usage?: number, now = Date.now()) {
  energy.set((s) => {
    const used = [...s.used.filter((u) => now - u.at < 60_000), ...(usage ? [{ at: now, n: usage }] : [])];
    if (e?.remainingTokens !== undefined)
      return { remaining: e.remainingTokens, resetAt: now + (e.resetMs ?? 60_000), used };
    return { remaining: TOKENS_PER_MINUTE - used.reduce((n, u) => n + u.n, 0), resetAt: now + 60_000, used };
  });
}

export const drained = (retryMs = 20_000, now = Date.now()) => energy.set({ remaining: 0, resetAt: now + retryMs });
export const isLow = (now = Date.now()) => {
  const s = energy.get();
  return s.remaining < TOKENS_PER_MINUTE * LOW && now < s.resetAt;
};
