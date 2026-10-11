import { deviceIdFor, roomIdFor } from '../ids.ts';
import type { DeviceConfig, HomeDraft, RoomConfig } from '../schemas.ts';
import type { Candidate } from './client.ts';

export interface Pick {
  candidate: Candidate;
  name: string;
  /** The room name to put it in; rooms are created as needed. */
  room: string;
  protected: boolean;
}

/** Turns what a person chose on the import screen into a home with a `source` on every device. */
export function configFromImport(name: string, picks: Pick[]): HomeDraft {
  const rooms: RoomConfig[] = [];
  const devices: DeviceConfig[] = [];
  const roomOf = new Map<string, string>();
  for (const p of picks) {
    if (!roomOf.has(p.room)) {
      const id = roomIdFor(p.room, rooms);
      rooms.push({ id, name: p.room.slice(0, 24), level: 0 });
      roomOf.set(p.room, id);
    }
    const room = roomOf.get(p.room)!;
    devices.push({
      id: deviceIdFor(p.candidate.kind, room, p.name, devices),
      name: p.name.slice(0, 32),
      room,
      kind: p.candidate.kind,
      style: p.candidate.style,
      ...(p.protected ? { protected: true } : {}),
      source: { type: 'ha', entity_id: p.candidate.entity_id },
    });
  }
  return {
    version: 1,
    name: name.slice(0, 40),
    rooms: rooms.length ? rooms : [{ id: 'home', name: 'Home', level: 0 }],
    devices,
  };
}
