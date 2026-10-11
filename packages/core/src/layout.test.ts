import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { autoLayout, type RoomPlace } from './layout.ts';
import { Style, type HomeDraft, type Kind } from './schemas.ts';

const KINDS: Kind[] = ['light', 'plug', 'lock', 'climate'];
const STYLES = Style.options;

const config = fc
  .record({
    rooms: fc.integer({ min: 1, max: 8 }),
    levels: fc.array(fc.constantFrom(0 as const, -1 as const), { minLength: 8, maxLength: 8 }),
    devices: fc.array(
      fc.record({
        room: fc.nat(7),
        kind: fc.constantFrom(...KINDS),
        style: fc.option(fc.constantFrom(...STYLES), { nil: undefined }),
      }),
      { maxLength: 40 },
    ),
  })
  .map(({ rooms, levels, devices }): HomeDraft => ({
    version: 1,
    name: 'x',
    rooms: Array.from({ length: rooms }, (_, i) => ({ id: `r${i}`, name: `R${i}`, level: levels[i]! })),
    devices: devices.map((d, i) => ({
      id: `${d.kind}.d${i}`,
      name: `D${i}`,
      room: `r${d.room % rooms}`,
      kind: d.kind,
      style: d.style,
    })),
  }));

const box = (r: RoomPlace) => ({
  x0: r.center[0] - r.size[0] / 2,
  x1: r.center[0] + r.size[0] / 2,
  z0: r.center[2] - r.size[1] / 2,
  z1: r.center[2] + r.size[1] / 2,
  y: r.center[1],
});
const overlap = (a: RoomPlace, b: RoomPlace) => {
  const p = box(a),
    q = box(b);
  return p.y === q.y && p.x0 < q.x1 && q.x0 < p.x1 && p.z0 < q.z1 && q.z0 < p.z1;
};

describe('autoLayout', () => {
  it('never overlaps rooms on the same level', () => {
    fc.assert(
      fc.property(config, (c) => {
        const { rooms } = autoLayout(c);
        for (const [i, a] of rooms.entries()) for (const b of rooms.slice(i + 1)) expect(overlap(a, b)).toBe(false);
      }),
    );
  });

  it('puts every device inside its own room', () => {
    fc.assert(
      fc.property(config, (c) => {
        const { rooms, pos } = autoLayout(c);
        for (const d of c.devices) {
          const b = box(rooms.find((r) => r.id === d.room)!);
          const [x, y, z] = pos[d.id]!;
          expect(y).toBe(b.y);
          expect(x).toBeGreaterThanOrEqual(b.x0);
          expect(x).toBeLessThanOrEqual(b.x1);
          expect(z).toBeGreaterThanOrEqual(b.z0);
          expect(z).toBeLessThanOrEqual(b.z1);
        }
      }),
    );
  });

  it('gives the same answer for the same input', () => {
    fc.assert(
      fc.property(config, (c) => {
        expect(autoLayout(c)).toEqual(autoLayout(structuredClone(c)));
      }),
    );
  });

  it('puts upstairs rooms three to a row and basements in their own row at y -2.4', () => {
    const c: HomeDraft = {
      version: 1,
      name: 'x',
      rooms: [
        ...['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, level: 0 as const })),
        { id: 'cellar', name: 'Cellar', level: -1 as const },
      ],
      devices: [],
    };
    const { rooms } = autoLayout(c);
    expect(new Set(rooms.slice(0, 3).map((r) => r.center[2])).size).toBe(1);
    expect(rooms[3]!.center[2]).toBeGreaterThan(rooms[0]!.center[2]);
    expect(rooms[4]!.center[1]).toBe(-2.4);
  });
});
