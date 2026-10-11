import type { Device, Excluded, Kind } from './schemas.ts';

const GROUP: Record<string, Kind> = { light: 'light', lights: 'light', lamp: 'light', lamps: 'light' };
const EVERYTHING = new Set(['everything', 'all', 'house']);
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && w !== 'the');

export function resolve(devices: Device[], text: string, room?: string) {
  const w = words(text);
  const named = devices.filter((d) => [d.name, ...(d.aliases ?? [])].some((n) => words(n).every((x) => w.includes(x))));
  if (named.length) return { targets: named, excluded: [] as Excluded[] };

  const kind = w.map((x) => GROUP[x]).find(Boolean);
  const wholeHouse = w.some((x) => EVERYTHING.has(x));
  // "all lights" is still a group request, so only a bare "everything" may reach plugs.
  const everything = wholeHouse && !kind;
  // Room ids may be several words joined by underscores ("master_bedroom"), so every part has to be spoken.
  const spoken = (id: string) => id.split('_').every((x) => w.includes(x));
  const scope = wholeHouse ? undefined : (devices.find((d) => spoken(d.room))?.room ?? room);
  const loose = devices.filter((d) =>
    everything ? d.kind !== 'lock' : d.kind === kind || words(d.name).some((x) => w.includes(x)),
  );
  const reason = (d: Device): Excluded['reason'] | undefined =>
    d.protected
      ? 'protected'
      : !everything && d.kind !== kind
        ? 'category'
        : scope && d.room !== scope
          ? 'out_of_room'
          : undefined;

  return {
    targets: loose.filter((d) => !reason(d)),
    excluded: loose.flatMap((d) => {
      const r = reason(d);
      return r ? [{ id: d.id, reason: r }] : [];
    }),
  };
}
