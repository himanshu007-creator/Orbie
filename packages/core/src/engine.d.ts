import { Clock } from './clock.ts';
import { type Tone } from './copy.ts';
import { Home } from './home.ts';
import { Ledger } from './ledger.ts';
import type { Action, Receipt } from './schemas.ts';
import { type Storage } from './storage.ts';
type Ctx = {
  utterance?: string;
  room?: string;
};
export declare class Engine {
  readonly home: Home;
  readonly ledger: Ledger;
  readonly clock: Clock;
  private secret;
  private plans;
  readonly say: {
    acted: (to: string, names: string[], fenced: string[]) => string;
    ready: (to: string, names: string[], fenced: string[]) => string;
    needsConfirm: (count: number, reasons: string[]) => string;
    blocked: (reason: string) => string;
    duplicate: () =>
      'Already done moments ago. Same receipt, no repeat.' | 'That was just done, so I did not repeat it.';
    fact: (rc: Receipt, nameOf: (id: string) => string) => string;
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
  constructor(home: Home, ledger: Ledger, clock: Clock, secret: string, tone: Tone);
  nameOf: (id: string) => string;
  private now;
  private fact;
  find(query?: string): {
    state: 'on' | 'off' | 'locked' | 'unlocked';
    id: string;
    name: string;
    kind: 'light' | 'plug' | 'lock' | 'climate';
    room: string;
    aliases?: string[] | undefined;
    protected?: boolean | undefined;
    caps?: string[] | undefined;
    initial?: 'on' | 'off' | 'locked' | 'unlocked' | undefined;
  }[];
  plan(
    cmd: {
      action: Action;
      target_text: string;
    },
    ctx: Ctx,
  ): Promise<{
    plan_id: `${string}-${string}-${string}-${string}-${string}`;
    verdict: string;
    targets: {
      device: {
        id: string;
        name: string;
        kind: 'light' | 'plug' | 'lock' | 'climate';
        room: string;
        aliases?: string[] | undefined;
        protected?: boolean | undefined;
        caps?: string[] | undefined;
        initial?: 'on' | 'off' | 'locked' | 'unlocked' | undefined;
      };
      to: 'on' | 'off' | 'locked' | 'unlocked';
    }[];
    excluded: {
      id: string;
      reason: 'protected' | 'category' | 'out_of_room';
    }[];
    hits: {
      id: string;
      verdict: 'block' | 'confirm' | 'collapse';
      why: string;
    }[];
    confirm_token: string | undefined;
  }>;
  act(
    planId: string,
    token?: string,
  ): Promise<{
    id: string;
    ts: string;
    kind: 'action' | 'observed' | 'undo' | 'refusal';
    actor: 'unknown' | 'voice_agent' | 'automation' | 'manual';
    changes: {
      id: string;
      from: 'on' | 'off' | 'locked' | 'unlocked';
      to: 'on' | 'off' | 'locked' | 'unlocked';
    }[];
    excluded: {
      id: string;
      reason: 'protected' | 'category' | 'out_of_room';
    }[];
    evidence: 'A' | 'B' | 'C' | '?';
    prev: string;
    hash: string;
    ref?: string | undefined;
    utterance?: string | undefined;
    room?: string | undefined;
    linkedTo?: string | undefined;
  }>;
  undo(receiptId?: string): Promise<
    | {
        conflicts: never[];
        target?: undefined;
        receipt?: undefined;
      }
    | {
        target: {
          id: string;
          ts: string;
          kind: 'action' | 'observed' | 'undo' | 'refusal';
          actor: 'unknown' | 'voice_agent' | 'automation' | 'manual';
          changes: {
            id: string;
            from: 'on' | 'off' | 'locked' | 'unlocked';
            to: 'on' | 'off' | 'locked' | 'unlocked';
          }[];
          excluded: {
            id: string;
            reason: 'protected' | 'category' | 'out_of_room';
          }[];
          evidence: 'A' | 'B' | 'C' | '?';
          prev: string;
          hash: string;
          ref?: string | undefined;
          utterance?: string | undefined;
          room?: string | undefined;
          linkedTo?: string | undefined;
        };
        conflicts: {
          id: string;
          expected: 'on' | 'off' | 'locked' | 'unlocked';
          actual: 'on' | 'off' | 'locked' | 'unlocked';
        }[];
        receipt?: undefined;
      }
    | {
        target: {
          id: string;
          ts: string;
          kind: 'action' | 'observed' | 'undo' | 'refusal';
          actor: 'unknown' | 'voice_agent' | 'automation' | 'manual';
          changes: {
            id: string;
            from: 'on' | 'off' | 'locked' | 'unlocked';
            to: 'on' | 'off' | 'locked' | 'unlocked';
          }[];
          excluded: {
            id: string;
            reason: 'protected' | 'category' | 'out_of_room';
          }[];
          evidence: 'A' | 'B' | 'C' | '?';
          prev: string;
          hash: string;
          ref?: string | undefined;
          utterance?: string | undefined;
          room?: string | undefined;
          linkedTo?: string | undefined;
        };
        receipt: {
          id: string;
          ts: string;
          kind: 'action' | 'observed' | 'undo' | 'refusal';
          actor: 'unknown' | 'voice_agent' | 'automation' | 'manual';
          changes: {
            id: string;
            from: 'on' | 'off' | 'locked' | 'unlocked';
            to: 'on' | 'off' | 'locked' | 'unlocked';
          }[];
          excluded: {
            id: string;
            reason: 'protected' | 'category' | 'out_of_room';
          }[];
          evidence: 'A' | 'B' | 'C' | '?';
          prev: string;
          hash: string;
          ref?: string | undefined;
          utterance?: string | undefined;
          room?: string | undefined;
          linkedTo?: string | undefined;
        };
        conflicts: {
          id: string;
          expected: 'on' | 'off' | 'locked' | 'unlocked';
          actual: 'on' | 'off' | 'locked' | 'unlocked';
        }[];
      }
  >;
  why(
    deviceText?: string,
    around?: string,
    windowMin?: number,
  ): Promise<{
    answerability: 'attributed' | 'partial' | 'unknown' | 'no_activity';
    facts: string[];
    cycle:
      | {
          periodMin: number;
          confidence: number;
        }
      | undefined;
    id: string;
  }>;
  timeline(
    windowMin: number,
    deviceId?: string,
  ): Promise<{
    receipts: {
      id: string;
      ts: string;
      kind: 'action' | 'observed' | 'undo' | 'refusal';
      actor: 'unknown' | 'voice_agent' | 'automation' | 'manual';
      changes: {
        id: string;
        from: 'on' | 'off' | 'locked' | 'unlocked';
        to: 'on' | 'off' | 'locked' | 'unlocked';
      }[];
      excluded: {
        id: string;
        reason: 'protected' | 'category' | 'out_of_room';
      }[];
      evidence: 'A' | 'B' | 'C' | '?';
      prev: string;
      hash: string;
      ref?: string | undefined;
      utterance?: string | undefined;
      room?: string | undefined;
      linkedTo?: string | undefined;
    }[];
    chain:
      | {
          ok: false;
          at: string;
          count?: undefined;
        }
      | {
          ok: true;
          count: number;
          at?: undefined;
        };
  }>;
  ghosts(windowMin: number): Promise<
    {
      id: string;
      count: number;
      cycle?:
        | {
            periodMin: number;
            confidence: number;
          }
        | undefined;
    }[]
  >;
  reset(): void;
}
export declare function createEngine(
  store?: Storage,
  o?: {
    clock?: Clock;
    secret?: string;
    tone?: Tone;
    home?: Home;
  },
): Promise<Engine>;
export {};
