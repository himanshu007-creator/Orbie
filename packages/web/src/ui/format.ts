import type { Device, Receipt } from '@receipts/core';

// The devices of whichever home is open. Names, kinds and rooms come from here, never from a hardcoded list.
const registry = new Map<string, Device>();
export const registerDevices = (devices: Device[]) => {
  registry.clear();
  for (const d of devices) registry.set(d.id, d);
};
export const deviceOf = (id: string) => registry.get(id);
export const nameOf = (id: string) => registry.get(id)?.name ?? id;
export const hhmm = (ts: string) => ts.slice(11, 16);

export const WHO: Record<Receipt['actor'], string> = {
  voice_agent: 'Voice assistant',
  automation: 'Automation',
  manual: 'Manual switch',
  unknown: 'Unknown source',
};

export const EVIDENCE: Record<Receipt['evidence'], string> = {
  A: 'A · confirmed by the hub after the command',
  B: 'B · attributed to a named automation or switch',
  C: 'C · requested, but the hub did not confirm the result',
  '?': '? · nobody claims this change',
};

export const STAMPS = [
  'VERIFIED',
  'PARTIAL',
  'OBSERVED',
  'UNEXPLAINED',
  'UNDONE',
  'REFUSED',
  'NO RECORD',
  'FENCED',
  'DRY RUN',
] as const;
export type StampKind = (typeof STAMPS)[number];

export const stampFor = (r: Receipt): StampKind =>
  r.dry
    ? 'DRY RUN'
    : r.kind === 'refusal'
      ? 'REFUSED'
      : r.kind === 'undo'
        ? 'UNDONE'
        : r.evidence === '?'
          ? 'UNEXPLAINED'
          : r.kind === 'observed'
            ? 'OBSERVED'
            : r.evidence === 'A'
              ? 'VERIFIED'
              : 'PARTIAL';

export const isOn = (s: string) => s === 'on' || s === 'unlocked';
