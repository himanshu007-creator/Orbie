import { Clock } from './clock.ts';
import type { Receipt } from './schemas.ts';
import type { Storage } from './storage.ts';
export declare const sha256: (s: string) => Promise<string>;
export type Draft = Omit<Receipt, 'id' | 'ts' | 'prev' | 'hash'>;
export declare class Ledger {
  private store;
  private clock;
  readonly items: Receipt[];
  private tail;
  private checked;
  private constructor();
  static open(store: Storage, clock: Clock): Promise<Ledger>;
  append(draft: Draft): Promise<Receipt>;
  idle: () => Promise<unknown>;
  verify(): Promise<
    | {
        ok: false;
        at: string;
        count?: undefined;
      }
    | {
        ok: true;
        count: number;
        at?: undefined;
      }
  >;
}
