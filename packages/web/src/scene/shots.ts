import { DEVICE_POS, ROOMS, SHOTS, roomOf } from './layout.ts';
import { flyTo, scene } from './store.ts';

export const flyToRoom = (id: string, cut = false, wide = false) => {
  const room = ROOMS.find((r) => r.id === id);
  if (!room) return;
  scene.set({ focusRoom: id });
  flyTo(SHOTS.room(room.center, wide), cut);
};

export const flyToOverview = (cut = false, wide = false) => {
  scene.set({ focusRoom: undefined });
  flyTo(SHOTS.overview(wide), cut);
};

export const flyToDevice = (id: string, room: string, cut = false) => {
  const at = DEVICE_POS[id];
  if (!at) return;
  scene.set({ focusRoom: room });
  flyTo(SHOTS.device(at, roomOf(room)?.center), cut);
};

/** Steps to the next or previous room, left to right across the house; from the overview it enters at either end. */
export const stepRoom = (dir: 1 | -1, cut = false) => {
  const order = [...ROOMS].sort((a, b) => a.center[0] - b.center[0] || a.center[2] - b.center[2]);
  if (!order.length) return;
  const at = order.findIndex((r) => r.id === scene.get().focusRoom);
  const next = at < 0 ? (dir > 0 ? 0 : order.length - 1) : (at + dir + order.length) % order.length;
  flyToRoom(order[next]!.id, cut);
};
