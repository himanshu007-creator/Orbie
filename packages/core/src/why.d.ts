import type { Receipt } from './schemas.ts';
export declare function why(
  items: Receipt[],
  id: string,
  around: number,
  fact: (r: Receipt) => string,
  window?: number,
): {
  answerability: 'attributed' | 'partial' | 'unknown' | 'no_activity';
  facts: string[];
  cycle:
    | {
        periodMin: number;
        confidence: number;
      }
    | undefined;
};
