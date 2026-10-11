import { createStore, useStore } from '../state/store.ts';
import type { ShotSpec } from './layout.ts';

export type Tier = 0 | 1 | 2 | 3;
export interface Shot extends ShotSpec {
  /** Counts up so the same shot twice still counts as a new request. */
  n: number;
  cut: boolean;
}
export interface SceneState {
  shot: Shot;
  hover?: string;
  selected?: string;
  /** Room the camera is looking at; it gets the real point lights. */
  focusRoom?: string;
  tier: Tier;
  /** When each device's shield dome started, in ms. */
  domes: Record<string, number>;
  lastUserInput: number;
  /** Ghost cycle ring: device id and period in minutes. */
  cycle?: { id: string; periodMin: number };
  /** Device the assistant is currently working on, for Tally and the arcs. */
  target?: string[];
  tool?: string;
  /** Last tool name and when its arcs should fade, so a fast call is still visible. */
  lastTool?: string;
  arcsUntil: number;
  /** When the camera last got a small jolt (a ghost appeared), in ms. */
  shakeAt?: number;
  /** The assistant's mood, mirrored from the UI so Tally can act it out. */
  mascot: 'idle' | 'listening' | 'thinking' | 'happy' | 'unsure' | 'sleepy';
}

export const hasWebGL2 = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};

export const scene = createStore<SceneState>({
  shot: { pos: [0, 24, 2], target: [0.5, -0.5, 0], n: 0, cut: true },
  tier: 3,
  domes: {},
  lastUserInput: performance.now(),
  arcsUntil: 0,
  mascot: 'idle',
});
export const useScene = <T>(pick: (s: SceneState) => T) => useStore(scene, pick);

// Quality steps down one notch at a time: bloom off, then dpr 1, then particles off.
export const degrade = () => scene.set((s) => ({ tier: Math.max(0, s.tier - 1) as Tier }));
export const noteInput = () => scene.set({ lastUserInput: performance.now() });
export const flyTo = (spec: ShotSpec, cut = false) => scene.set((s) => ({ shot: { ...spec, n: s.shot.n + 1, cut } }));
