import { DEVICES, type Receipt } from '@receipts/core';

const NAMES = new Map(DEVICES.map((d) => [d.id, d.name]));
export const nameOf = (id: string) => NAMES.get(id) ?? id;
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
] as const;
export type StampKind = (typeof STAMPS)[number];

export const stampFor = (r: Receipt): StampKind =>
  r.kind === 'refusal'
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
