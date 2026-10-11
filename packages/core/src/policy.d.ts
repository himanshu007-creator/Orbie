import type { Device, Hit, Power, Receipt } from './schemas.ts';
export type Draft2 = {
  device: Device;
  to: Power;
}[];
export declare const evaluate: (p: Draft2, h: Receipt[], now: number) => Hit[];
export declare const verdictOf: (hits: Hit[]) => 'allow' | 'block' | 'confirm' | 'collapse';
