import {
  HomeConfig,
  deviceIdFor,
  roomIdFor,
  type DeviceConfig,
  type HomeDraft,
  type Kind,
  type Power,
  type Style,
} from '@receipts/core';
import { createStore } from '../state/store.ts';

export const MAX_ROOMS = 8;
export const MAX_DEVICES = 40;

/** The home being edited in the wizard. The 3D preview renders it live; nothing is saved until the last step. */
export const draft = createStore<{ home?: HomeDraft }>({});

export interface Preset {
  label: string;
  name: string;
  kind: Kind;
  style: Style;
  protected?: boolean;
  initial?: Power;
  aliases?: string[];
  caps?: string[];
}

// Data, not code: a new one-tap preset is one more row.
export const PRESETS: Preset[] = [
  { label: 'Ceiling light', name: 'Ceiling light', kind: 'light', style: 'pendant', initial: 'on' },
  { label: 'Lamp', name: 'Lamp', kind: 'light', style: 'lamp', initial: 'on' },
  { label: 'TV', name: 'TV', kind: 'plug', style: 'tv', aliases: ['television'] },
  { label: 'Heater', name: 'Heater', kind: 'plug', style: 'heater' },
  { label: 'Coffee maker', name: 'Coffee maker', kind: 'plug', style: 'coffee', aliases: ['coffee'], caps: ['brew'] },
  { label: 'Freezer', name: 'Freezer', kind: 'plug', style: 'freezer', protected: true, initial: 'on' },
  { label: 'Front door lock', name: 'Front door', kind: 'lock', style: 'lock', initial: 'locked' },
];

export const STYLE_CHOICES: { style: Style; label: string; kind: Kind }[] = [
  { style: 'pendant', label: 'Ceiling light', kind: 'light' },
  { style: 'lamp', label: 'Floor lamp', kind: 'light' },
  { style: 'table', label: 'Table lamp', kind: 'light' },
  { style: 'sconce', label: 'Wall light', kind: 'light' },
  { style: 'strip', label: 'Light strip', kind: 'light' },
  { style: 'tv', label: 'TV', kind: 'plug' },
  { style: 'heater', label: 'Heater', kind: 'plug' },
  { style: 'coffee', label: 'Coffee maker', kind: 'plug' },
  { style: 'grow', label: 'Grow lights', kind: 'plug' },
  { style: 'freezer', label: 'Freezer', kind: 'plug' },
  { style: 'plug', label: 'Other plug', kind: 'plug' },
  { style: 'lock', label: 'Door lock', kind: 'lock' },
  { style: 'dial', label: 'Thermostat', kind: 'climate' },
];

export const addRoom = (h: HomeDraft, name: string, level: 0 | -1 = 0): HomeDraft =>
  h.rooms.length >= MAX_ROOMS
    ? h
    : { ...h, rooms: [...h.rooms, { id: roomIdFor(name, h.rooms), name: name.slice(0, 24), level }] };

export const renameRoom = (h: HomeDraft, id: string, name: string): HomeDraft => ({
  ...h,
  rooms: h.rooms.map((r) => (r.id === id ? { ...r, name: name.slice(0, 24) } : r)),
});

export const setLevel = (h: HomeDraft, id: string, level: 0 | -1): HomeDraft => ({
  ...h,
  rooms: h.rooms.map((r) => (r.id === id ? { ...r, level, box: undefined } : r)),
});

/** Removing a room removes its devices too, so the home never holds a device in a room that is gone. */
export const removeRoom = (h: HomeDraft, id: string): HomeDraft =>
  h.rooms.length <= 1
    ? h
    : { ...h, rooms: h.rooms.filter((r) => r.id !== id), devices: h.devices.filter((d) => d.room !== id) };

export const addDevice = (h: HomeDraft, room: string, d: Omit<Preset, 'label'>): HomeDraft => {
  if (h.devices.length >= MAX_DEVICES) return h;
  const device: DeviceConfig = {
    id: deviceIdFor(d.kind, room, d.name, h.devices),
    name: d.name.slice(0, 32),
    room,
    kind: d.kind,
    style: d.style,
    ...(d.protected ? { protected: true } : {}),
    ...(d.initial ? { initial: d.initial } : {}),
    ...(d.aliases?.length ? { aliases: d.aliases.slice(0, 4) } : {}),
    ...(d.caps ? { caps: d.caps } : {}),
  };
  return { ...h, devices: [...h.devices, device] };
};

export const removeDevice = (h: HomeDraft, id: string): HomeDraft => ({
  ...h,
  devices: h.devices.filter((d) => d.id !== id),
});

export const toggleProtected = (h: HomeDraft, id: string): HomeDraft => ({
  ...h,
  devices: h.devices.map((d) => (d.id === id ? { ...d, protected: d.protected ? undefined : true } : d)),
});

/** Friendly problems with a draft, or nothing if it can be saved. */
export const problems = (h: HomeDraft): string[] => {
  if (!h.devices.length) return ['Add at least one device.'];
  const parsed = HomeConfig.safeParse(h);
  return parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

export const parseImport = (text: string): { home?: HomeDraft; error?: string } => {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: 'That file is not valid JSON.' };
  }
  const parsed = HomeConfig.safeParse(json);
  return parsed.success
    ? { home: parsed.data }
    : {
        error: parsed.error.issues[0]
          ? `${parsed.error.issues[0].path.join('.')}: ${parsed.error.issues[0].message}`
          : 'Not a home.json',
      };
};
