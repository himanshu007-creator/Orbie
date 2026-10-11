import * as z from 'zod/v4';

export const Kind = z.enum(['light', 'plug', 'lock', 'climate']);
export const Power = z.enum(['on', 'off', 'locked', 'unlocked']);
export const Evidence = z.enum(['A', 'B', 'C', '?']);
export const Reason = z.enum(['protected', 'category', 'out_of_room']);
export const Verdict = z.enum(['allow', 'block', 'confirm', 'collapse']);
export const Answerability = z.enum(['attributed', 'partial', 'unknown', 'no_activity']);
export const Action = z.enum(['on', 'off', 'lock', 'unlock']);
export const Actor = z.enum(['voice_agent', 'automation', 'manual', 'unknown']);

export const Device = z.object({
  id: z.string(),
  name: z.string(),
  aliases: z.array(z.string()).optional(),
  kind: Kind,
  room: z.string(),
  protected: z.boolean().optional(),
  caps: z.array(z.string()).optional(),
  initial: Power.optional(),
});

export const Change = z.object({ id: z.string(), from: Power, to: Power });
export const Excluded = z.object({ id: z.string(), reason: Reason });
export const Receipt = z.object({
  id: z.string(),
  ts: z.string(),
  kind: z.enum(['action', 'observed', 'undo', 'refusal']),
  actor: Actor,
  ref: z.string().optional(),
  utterance: z.string().optional(),
  room: z.string().optional(),
  changes: z.array(Change),
  excluded: z.array(Excluded),
  evidence: Evidence,
  linkedTo: z.string().optional(),
  prev: z.string(),
  hash: z.string(),
});

export const Hit = z.object({ id: z.string(), verdict: z.enum(['block', 'confirm', 'collapse']), why: z.string() });
export const Cycle = z.object({ periodMin: z.number(), confidence: z.number() });
export const Ghost = z.object({ id: z.string(), count: z.number(), cycle: Cycle.optional() });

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
