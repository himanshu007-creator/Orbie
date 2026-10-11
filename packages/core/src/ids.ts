import type { DeviceConfig, Kind, RoomConfig } from './schemas.ts';

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'item';
export const unique = (base: string, taken: Set<string>) => {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  return id;
};

export const roomIdFor = (name: string, rooms: RoomConfig[]) =>
  unique(/^[a-z]/.test(slug(name)) ? slug(name) : `r_${slug(name)}`, new Set(rooms.map((r) => r.id))).slice(0, 24);
export const deviceIdFor = (kind: Kind, room: string, name: string, devices: DeviceConfig[]) =>
  unique(`${kind}.${slug(room)}_${slug(name)}`.slice(0, 44), new Set(devices.map((d) => d.id)));
