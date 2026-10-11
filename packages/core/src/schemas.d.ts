import * as z from 'zod/v4';
export declare const Kind: z.ZodEnum<{
  light: 'light';
  plug: 'plug';
  lock: 'lock';
  climate: 'climate';
}>;
export declare const Power: z.ZodEnum<{
  on: 'on';
  off: 'off';
  locked: 'locked';
  unlocked: 'unlocked';
}>;
export declare const Evidence: z.ZodEnum<{
  A: 'A';
  B: 'B';
  C: 'C';
  '?': '?';
}>;
export declare const Reason: z.ZodEnum<{
  protected: 'protected';
  category: 'category';
  out_of_room: 'out_of_room';
}>;
export declare const Verdict: z.ZodEnum<{
  allow: 'allow';
  block: 'block';
  confirm: 'confirm';
  collapse: 'collapse';
}>;
export declare const Answerability: z.ZodEnum<{
  attributed: 'attributed';
  partial: 'partial';
  unknown: 'unknown';
  no_activity: 'no_activity';
}>;
export declare const Action: z.ZodEnum<{
  lock: 'lock';
  on: 'on';
  off: 'off';
  unlock: 'unlock';
}>;
export declare const Actor: z.ZodEnum<{
  unknown: 'unknown';
  voice_agent: 'voice_agent';
  automation: 'automation';
  manual: 'manual';
}>;
export declare const Device: z.ZodObject<
  {
    id: z.ZodString;
    name: z.ZodString;
    aliases: z.ZodOptional<z.ZodArray<z.ZodString>>;
    kind: z.ZodEnum<{
      light: 'light';
      plug: 'plug';
      lock: 'lock';
      climate: 'climate';
    }>;
    room: z.ZodString;
    protected: z.ZodOptional<z.ZodBoolean>;
    caps: z.ZodOptional<z.ZodArray<z.ZodString>>;
    initial: z.ZodOptional<
      z.ZodEnum<{
        on: 'on';
        off: 'off';
        locked: 'locked';
        unlocked: 'unlocked';
      }>
    >;
  },
  z.core.$strip
>;
export declare const Change: z.ZodObject<
  {
    id: z.ZodString;
    from: z.ZodEnum<{
      on: 'on';
      off: 'off';
      locked: 'locked';
      unlocked: 'unlocked';
    }>;
    to: z.ZodEnum<{
      on: 'on';
      off: 'off';
      locked: 'locked';
      unlocked: 'unlocked';
    }>;
  },
  z.core.$strip
>;
export declare const Excluded: z.ZodObject<
  {
    id: z.ZodString;
    reason: z.ZodEnum<{
      protected: 'protected';
      category: 'category';
      out_of_room: 'out_of_room';
    }>;
  },
  z.core.$strip
>;
export declare const Receipt: z.ZodObject<
  {
    id: z.ZodString;
    ts: z.ZodString;
    kind: z.ZodEnum<{
      action: 'action';
      observed: 'observed';
      undo: 'undo';
      refusal: 'refusal';
    }>;
    actor: z.ZodEnum<{
      unknown: 'unknown';
      voice_agent: 'voice_agent';
      automation: 'automation';
      manual: 'manual';
    }>;
    ref: z.ZodOptional<z.ZodString>;
    utterance: z.ZodOptional<z.ZodString>;
    room: z.ZodOptional<z.ZodString>;
    changes: z.ZodArray<
      z.ZodObject<
        {
          id: z.ZodString;
          from: z.ZodEnum<{
            on: 'on';
            off: 'off';
            locked: 'locked';
            unlocked: 'unlocked';
          }>;
          to: z.ZodEnum<{
            on: 'on';
            off: 'off';
            locked: 'locked';
            unlocked: 'unlocked';
          }>;
        },
        z.core.$strip
      >
    >;
    excluded: z.ZodArray<
      z.ZodObject<
        {
          id: z.ZodString;
          reason: z.ZodEnum<{
            protected: 'protected';
            category: 'category';
            out_of_room: 'out_of_room';
          }>;
        },
        z.core.$strip
      >
    >;
    evidence: z.ZodEnum<{
      A: 'A';
      B: 'B';
      C: 'C';
      '?': '?';
    }>;
    linkedTo: z.ZodOptional<z.ZodString>;
    prev: z.ZodString;
    hash: z.ZodString;
  },
  z.core.$strip
>;
export declare const Hit: z.ZodObject<
  {
    id: z.ZodString;
    verdict: z.ZodEnum<{
      block: 'block';
      confirm: 'confirm';
      collapse: 'collapse';
    }>;
    why: z.ZodString;
  },
  z.core.$strip
>;
export declare const Cycle: z.ZodObject<
  {
    periodMin: z.ZodNumber;
    confidence: z.ZodNumber;
  },
  z.core.$strip
>;
export declare const Ghost: z.ZodObject<
  {
    id: z.ZodString;
    count: z.ZodNumber;
    cycle: z.ZodOptional<
      z.ZodObject<
        {
          periodMin: z.ZodNumber;
          confidence: z.ZodNumber;
        },
        z.core.$strip
      >
    >;
  },
  z.core.$strip
>;
export type Kind = z.infer<typeof Kind>;
export type Power = z.infer<typeof Power>;
export type Evidence = z.infer<typeof Evidence>;
export type Reason = z.infer<typeof Reason>;
export type Verdict = z.infer<typeof Verdict>;
export type Answerability = z.infer<typeof Answerability>;
export type Action = z.infer<typeof Action>;
export type Device = z.infer<typeof Device>;
export type Change = z.infer<typeof Change>;
export type Excluded = z.infer<typeof Excluded>;
export type Receipt = z.infer<typeof Receipt>;
export type Hit = z.infer<typeof Hit>;
export type Ghost = z.infer<typeof Ghost>;
