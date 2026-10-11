import type { HomeDraft, Kind, Style, Wall } from './schemas.ts';

export type Vec3 = [number, number, number];
export interface RoomPlace {
  id: string;
  center: Vec3;
  size: [number, number];
  walls: Wall[];
}
export interface Layout {
  rooms: RoomPlace[];
  /** Where each device stands (y is the floor of its room); the recipe decides how it looks from there. */
  pos: Record<string, Vec3>;
}

export const STYLE_BY_KIND: Record<Kind, Style> = { light: 'pendant', plug: 'plug', lock: 'lock', climate: 'dial' };
export const styleOf = (d: { kind: Kind; style?: Style }): Style => d.style ?? STYLE_BY_KIND[d.kind];

const BASEMENT_Y = -2.4;
const GAP = 0.4;
const PER_ROW = 3;
const WALL_STYLES: Style[] = ['sconce', 'strip', 'dial'];
const edges = ({ center: [x, , z], size: [w, d] }: RoomPlace) => ({
  left: x - w / 2,
  right: x + w / 2,
  back: z - d / 2,
  front: z + d / 2,
});
const spread = (i: number, count: number, from: number, span: number) => from + ((i + 1) * span) / (count + 1);

/**
 * Places rooms in a grid (three to a row; basement rooms in a row beside it) and devices along their walls.
 * Pure and deterministic. Rooms and devices with explicit coordinates keep them; the rest are filled in around them.
 */
export function autoLayout(config: HomeDraft): Layout {
  const count = (room: string) => config.devices.filter((d) => d.room === room).length;
  const sized = (id: string): [number, number] => {
    const s = 3.5 + 0.6 * Math.floor(count(id) / 3);
    return [s, s];
  };

  const placed = new Map<string, RoomPlace>();
  for (const r of config.rooms)
    if (r.box) placed.set(r.id, { id: r.id, center: r.box.center, size: r.box.size, walls: r.box.walls });

  const auto = (level: 0 | -1) => config.rooms.filter((r) => !r.box && r.level === level);
  const upstairs = auto(0);
  const pitch = Math.max(0, ...upstairs.map((r) => sized(r.id)[0])) + GAP;
  const fixedFront = Math.max(-Infinity, ...[...placed.values()].map((p) => edges(p).front));
  const anchored = placed.size > 0; // evaluated once: `placed` grows as rooms are added below
  const startZ = anchored ? fixedFront + GAP + pitch / 2 : 0;
  const rows = Math.ceil(upstairs.length / PER_ROW);

  upstairs.forEach((r, i) => {
    const row = Math.floor(i / PER_ROW);
    const inRow = Math.min(PER_ROW, upstairs.length - row * PER_ROW);
    const col = i % PER_ROW;
    placed.set(r.id, {
      id: r.id,
      center: [
        (col - (inRow - 1) / 2) * pitch,
        0,
        startZ + (row - (rows - 1) / 2) * pitch + (anchored ? ((rows - 1) / 2) * pitch : 0),
      ],
      size: sized(r.id),
      walls: ['back', ...(col === 0 ? (['left'] as const) : []), ...(col === inRow - 1 ? (['right'] as const) : [])],
    });
  });

  const below = auto(-1);
  const rightEdge = Math.max(0, ...[...placed.values()].map((p) => edges(p).right));
  const rowZ = upstairs.length ? placed.get(upstairs[0]!.id)!.center[2] : 0;
  let cursor = rightEdge + 1;
  below.forEach((r, i) => {
    const size = sized(r.id);
    placed.set(r.id, {
      id: r.id,
      center: [cursor + size[0] / 2, BASEMENT_Y, rowZ],
      size,
      walls: i === below.length - 1 ? ['back', 'right'] : ['back'],
    });
    cursor += size[0] + GAP;
  });

  const rooms = config.rooms.map((r) => placed.get(r.id)!);
  const pos: Record<string, Vec3> = {};
  for (const room of rooms) {
    const here = config.devices.filter((d) => d.room === room.id);
    const e = edges(room);
    const y = room.center[1];
    const group = (pick: (s: Style) => boolean) => here.filter((d) => pick(styleOf(d)));
    const ceiling = group((s) => s === 'pendant');
    const walls = group((s) => WALL_STYLES.includes(s));
    const doors = group((s) => s === 'lock');
    const floor = group((s) => s !== 'pendant' && !WALL_STYLES.includes(s) && s !== 'lock');
    ceiling.forEach((d, i) => (pos[d.id] = [room.center[0] + (i - (ceiling.length - 1) / 2) * 1.2, y, room.center[2]]));
    walls.forEach((d, i) => (pos[d.id] = [spread(i, walls.length, e.left, room.size[0]), y, e.back + 0.1]));
    doors.forEach((d, i) => (pos[d.id] = [e.left + 0.13, y, Math.max(e.back + 0.6, e.front - 0.8 - i * 1.2)]));
    floor.forEach((d, i) => {
      const row = Math.floor(i / 4);
      const inRow = Math.min(4, floor.length - row * 4);
      pos[d.id] = [spread(i % 4, inRow, e.left, room.size[0]), y, Math.min(e.front - 0.3, e.back + 0.7 + row * 0.9)];
    });
  }
  // Explicit placement always wins.
  for (const d of config.devices) if (d.at) pos[d.id] = d.at;
  return { rooms, pos };
}
