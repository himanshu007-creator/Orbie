import { DEMO_CONFIG, TEMPLATES, deviceIdFor, roomIdFor, type HomeDraft } from '@receipts/core';
import { describe, expect, it } from 'vitest';
import {
  MAX_DEVICES,
  MAX_ROOMS,
  PRESETS,
  addDevice,
  addRoom,
  parseImport,
  problems,
  removeRoom,
  toggleProtected,
} from './draft.ts';

const empty = (): HomeDraft => structuredClone(TEMPLATES.find((t) => t.id === 'empty')!.home);

describe('wizard draft operations', () => {
  it('generates valid, unique ids from names', () => {
    const h = addRoom(addRoom(empty(), 'Master bedroom'), 'Master bedroom');
    expect(h.rooms.map((r) => r.id)).toEqual(['living', 'master_bedroom', 'master_bedroom_2']);
    expect(roomIdFor('2nd floor', h.rooms)).toBe('r_2nd_floor');
    expect(deviceIdFor('light', 'living', 'Ceiling light!', [])).toBe('light.living_ceiling_light');
  });

  it('adds presets with their protection, starting state and abilities', () => {
    let h = empty();
    for (const p of PRESETS) h = addDevice(h, 'living', p);
    expect(h.devices).toHaveLength(PRESETS.length);
    expect(h.devices.find((d) => d.style === 'freezer')).toMatchObject({ protected: true, initial: 'on' });
    expect(h.devices.find((d) => d.style === 'coffee')).toMatchObject({ caps: ['brew'], aliases: ['coffee'] });
    expect(problems(h)).toEqual([]);
  });

  it('enforces the limits of 8 rooms and 40 devices', () => {
    let h = empty();
    for (let i = 0; i < 12; i++) h = addRoom(h, `Room ${i}`);
    expect(h.rooms).toHaveLength(MAX_ROOMS);
    for (let i = 0; i < 50; i++) h = addDevice(h, 'living', PRESETS[0]!);
    expect(h.devices).toHaveLength(MAX_DEVICES);
  });

  it('removes a room together with its devices and always keeps one room', () => {
    const h = removeRoom(DEMO_CONFIG, 'kitchen');
    expect(h.devices.some((d) => d.room === 'kitchen')).toBe(false);
    expect(problems(h)).toEqual([]);
    expect(removeRoom(empty(), 'living').rooms).toHaveLength(1);
  });

  it('says what is wrong instead of letting an empty home be saved', () => {
    expect(problems(empty())).toEqual(['Add at least one device.']);
    expect(problems(toggleProtected(DEMO_CONFIG, 'light.hall_lamp'))).toEqual([]);
  });

  it('imports a home.json and explains a bad one', () => {
    expect(parseImport(JSON.stringify(DEMO_CONFIG)).home?.name).toBe('Demo apartment');
    expect(parseImport('{nope').error).toContain('not valid JSON');
    expect(
      parseImport(JSON.stringify({ ...DEMO_CONFIG, devices: [{ id: 'x', name: 'x', kind: 'light', room: 'living' }] }))
        .error,
    ).toContain('devices');
  });
});
