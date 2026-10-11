import { ROOMS, SHOTS } from './layout.ts';
import { flyTo, scene } from './store.ts';

export const flyToRoom = (id: string, cut = false) => {
  const room = ROOMS.find((r) => r.id === id);
  if (!room) return;
  scene.set({ focusRoom: id });
  flyTo(SHOTS.room(room.center), cut);
};

export const flyToOverview = (cut = false) => {
  scene.set({ focusRoom: undefined });
  flyTo(SHOTS.overview(), cut);
};
