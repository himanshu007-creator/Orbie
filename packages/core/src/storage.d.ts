import type { Receipt } from './schemas.ts';
export interface Storage {
  load(): Promise<Receipt[]>;
  append(r: Receipt): Promise<void>;
}
export declare const memoryStorage: () => Storage;
export declare const jsonlStorage: (path: string) => Storage;
