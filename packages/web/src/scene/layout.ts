import { autoLayout, type HomeDraft, type Layout, type RoomPlace, type Vec3 } from '@receipts/core';
import { scene } from './store.ts';

export type { Vec3 };
export type RoomSpec = RoomPlace;
export interface ShotSpec {
  pos: Vec3;
  target: Vec3;
}

// These two are filled in place whenever the home changes, so every module that imports them sees the current home
// without being told. `layoutVersion` in the scene store tells React when to re-render.
export const ROOMS: RoomSpec[] = [];
export const DEVICE_POS: Record<string, Vec3> = {};
/** What each room is called, for its label in the scene (ids are for machines: `living_room`). */
export const ROOM_NAMES: Record<string, string> = {};

export const setLayout = (layout: Layout) => {
  ROOMS.splice(0, ROOMS.length, ...layout.rooms);
  for (const id of Object.keys(DEVICE_POS)) delete DEVICE_POS[id];
  Object.assign(DEVICE_POS, layout.pos);
  scene.set((s) => ({ layoutVersion: s.layoutVersion + 1 }));
};
export const applyConfig = (config: HomeDraft) => {
  for (const id of Object.keys(ROOM_NAMES)) delete ROOM_NAMES[id];
  for (const r of config.rooms) ROOM_NAMES[r.id] = r.name;
  setLayout(autoLayout(config));
};

export const roomOf = (id: string) => ROOMS.find((r) => r.id === id);

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// The demo apartment spans about 11 m; bigger homes pull the overview back in proportion.
const REFERENCE_EXTENT = 11.25;
const OVERVIEW_OFFSET: Vec3 = [11, 13.3, 14.5];

const bounds = () => {
  const xs = ROOMS.flatMap((r) => [r.center[0] - r.size[0] / 2, r.center[0] + r.size[0] / 2]);
  const zs = ROOMS.flatMap((r) => [r.center[2] - r.size[1] / 2, r.center[2] + r.size[1] / 2]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, extent: Math.max(x1 - x0, z1 - z0) };
};
export const overviewDistance = () => {
  if (!ROOMS.length) return 28;
  return Math.hypot(...OVERVIEW_OFFSET) * Math.max(1, bounds().extent / REFERENCE_EXTENT);
};

export const SHOTS = {
  // `wide` stands further back, so the landing page can keep the whole house clear of its text.
  overview: (wide = false): ShotSpec => {
    if (!ROOMS.length) return { pos: [11.5, 12.5, 14.5], target: [0.5, -0.8, 0] };
    const { cx, cz, extent } = bounds();
    // Small homes come closer so the house fills the screen; big ones pull back to fit.
    const k = Math.max(0.6, extent / REFERENCE_EXTENT) * (wide ? 1.45 : 1);
    const target: Vec3 = [cx, -0.8, cz];
    return { pos: add(target, [OVERVIEW_OFFSET[0] * k, OVERVIEW_OFFSET[1] * k, OVERVIEW_OFFSET[2] * k]), target };
  },
  // `wide` pulls back so the neighbouring rooms stay in frame; the landing page uses it behind its text.
  room: (c: Vec3, wide = false): ShotSpec => {
    const k = wide ? 1.9 : 1;
    return { pos: add(c, [4.5 * k, 5 * k, 5.5 * k]), target: c };
  },
  // Rooms are open at the front and walled on the other three sides, so the camera always stands in front of the
  // device, leaning toward the room's middle: a wall can never sit between the lens and what was clicked.
  device: (p: Vec3, room?: Vec3): ShotSpec => {
    const lean = room ? Math.max(-1.2, Math.min(1.2, (room[0] - p[0]) * 0.5)) : 0;
    return { pos: add(p, [lean, 3.0, 3.8]), target: add(p, [0, 0.3, 0]) };
  },
};
