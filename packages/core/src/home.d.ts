import type { Device, Power, Receipt } from './schemas.ts';
export type Source = {
  actor: Receipt['actor'];
  ref?: string;
};
export type Observed = {
  id: string;
  from: Power;
  to: Power;
  source: Source;
};
export declare const DEVICES: Device[];
export declare class Home {
  readonly devices: Device[];
  readonly state: Map<string, 'on' | 'off' | 'locked' | 'unlocked'>;
  private subs;
  constructor(devices?: Device[]);
  set(id: string, to: Power, source: Source): Power;
  reset(): void;
  subscribe(cb: (c: Observed) => void): () => boolean;
}
