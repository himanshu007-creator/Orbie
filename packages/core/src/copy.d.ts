import type { Receipt } from './schemas.ts';
export type Tone = 'plain' | 'receipts';
type Names = (id: string) => string;
export declare const copy: (tone: Tone) => {
  acted: (to: string, names: string[], fenced: string[]) => string;
  ready: (to: string, names: string[], fenced: string[]) => string;
  needsConfirm: (count: number, reasons: string[]) => string;
  blocked: (reason: string) => string;
  duplicate: () => 'Already done moments ago. Same receipt, no repeat.' | 'That was just done, so I did not repeat it.';
  fact: (rc: Receipt, nameOf: Names) => string;
  whyAttributed: (facts: string[]) => string;
  whyPartial: (facts: string[]) => string;
  whyUnknown: () => string;
  whyNoActivity: (name: string) => string;
  undone: (names: string[]) => string;
  undoConflict: (names: string[]) => string;
  nothingToUndo: () => string;
  ghosts: (
    found: {
      name: string;
      count: number;
      periodMin?: number;
    }[],
  ) => string;
};
export {};
