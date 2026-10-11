export type Vec3 = [number, number, number];
export type Wall = 'back' | 'left' | 'right';

export interface RoomSpec {
  id: string;
  center: Vec3;
  size: [number, number];
  walls: Wall[];
}

// Metres, y up. The basement hangs lower so the house reads as a floating island.
export const ROOMS: RoomSpec[] = [
  { id: 'living', center: [-3, 0, -2], size: [5, 4], walls: ['back', 'left'] },
  { id: 'bedroom', center: [2.5, 0, -2], size: [4, 4], walls: ['back', 'right'] },
  { id: 'hallway', center: [-3, 0, 2.5], size: [3.5, 3], walls: ['left'] },
  { id: 'kitchen', center: [0.5, 0, 2.5], size: [3.5, 3], walls: ['back'] },
  { id: 'basement', center: [4, -2.4, 2.5], size: [3.5, 3], walls: ['back', 'right'] },
];

export const DEVICE_POS: Record<string, Vec3> = {
  'light.lr_ceiling': [-3, 0, -2],
  'light.lr_lamp': [-4.8, 0, -0.8],
  'plug.lr_tv': [-3, 0, -3.6],
  'plug.lr_heater': [-1.2, 0, -3.3],
  'light.br_ceiling': [2.5, 0, -2],
  'light.br_bedside': [3.9, 0, -3.3],
  'light.hall_lamp': [-4.3, 0, 1.9],
  'lock.front': [-4.62, 0, 3.2],
  'climate.hall': [-3, 0, 1.12],
  'light.k_strip': [0.5, 0, 1.08],
  'plug.k_coffee': [1.7, 0, 1.5],
  'light.bs_main': [4, -2.4, 2.5],
  'plug.bs_grow': [3.3, -2.4, 1.6],
  'plug.bs_freezer': [5.1, -2.4, 3.3],
};

export const roomOf = (id: string) => ROOMS.find((r) => r.id === id);

export type ShotSpec = { pos: Vec3; target: Vec3 };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export const SHOTS = {
  overview: (): ShotSpec => ({ pos: [11.5, 12.5, 14.5], target: [0.5, -0.8, 0] }),
  room: (c: Vec3): ShotSpec => ({ pos: add(c, [4.5, 5, 5.5]), target: c }),
  device: (p: Vec3): ShotSpec => ({ pos: add(p, [2.2, 2.0, 2.6]), target: add(p, [0, 0.6, 0]) }),
};
