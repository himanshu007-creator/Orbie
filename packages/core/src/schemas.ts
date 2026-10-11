import * as z from 'zod/v4';

export const Kind = z.enum(['light', 'plug', 'lock', 'climate']);
export const Power = z.enum(['on', 'off', 'locked', 'unlocked']);
export const Evidence = z.enum(['A', 'B', 'C', '?']);
export const Reason = z.enum(['protected', 'category', 'out_of_room']);
export const Verdict = z.enum(['allow', 'block', 'confirm', 'collapse']);
export const Answerability = z.enum(['attributed', 'partial', 'unknown', 'no_activity']);
export const Action = z.enum(['on', 'off', 'lock', 'unlock']);
export const Actor = z.enum(['voice_agent', 'automation', 'manual', 'unknown']);

export const Style = z.enum([
  'pendant',
  'lamp',
  'table',
  'sconce',
  'strip',
  'tv',
  'heater',
  'coffee',
  'grow',
  'freezer',
  'lock',
  'dial',
  'plug',
]);
/** Where a device's real state comes from. Absent means the simulated home. */
export const DeviceSource = z.object({ type: z.literal('ha'), entity_id: z.string() });

export const Device = z.object({
  id: z.string(),
  name: z.string(),
  aliases: z.array(z.string()).optional(),
  kind: Kind,
  room: z.string(),
  protected: z.boolean().optional(),
  caps: z.array(z.string()).optional(),
  initial: Power.optional(),
  style: Style.optional(),
  source: DeviceSource.optional(),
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
  /** Set when Receipts planned and recorded an action but, in preview mode, never touched the real device. */
  dry: z.boolean().optional(),
  prev: z.string(),
  hash: z.string(),
});

export const Hit = z.object({ id: z.string(), verdict: z.enum(['block', 'confirm', 'collapse']), why: z.string() });
export const Cycle = z.object({ periodMin: z.number(), confidence: z.number() });
export const Ghost = z.object({ id: z.string(), count: z.number(), cycle: Cycle.optional() });

const Id = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/)
  .max(24);
const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
export const Wall = z.enum(['back', 'left', 'right']);
export const RoomConfig = z.object({
  id: Id,
  name: z.string().min(1).max(24),
  level: z.union([z.literal(0), z.literal(-1)]),
  /** Explicit placement; rooms without it are placed by autoLayout. */
  box: z
    .object({ center: Vec3, size: z.tuple([z.number().positive(), z.number().positive()]), walls: z.array(Wall) })
    .optional(),
});
export const DeviceConfig = Device.extend({
  id: z
    .string()
    .regex(/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/)
    .max(48),
  name: z.string().min(1).max(32),
  room: Id,
  aliases: z.array(z.string().max(24)).max(4).optional(),
  at: Vec3.optional(),
});
const HomeShape = z.object({
  version: z.literal(1),
  name: z.string().max(40),
  rooms: z.array(RoomConfig).min(1).max(8),
  devices: z.array(DeviceConfig).max(40),
});
/** A home that may still be mid-edit (for example no devices yet). */
export const HomeDraft = HomeShape;
export const HomeConfig = HomeShape.extend({ devices: z.array(DeviceConfig).min(1).max(40) }).superRefine((h, ctx) => {
  const rooms = new Set(h.rooms.map((r) => r.id));
  if (rooms.size !== h.rooms.length)
    ctx.addIssue({ code: 'custom', message: 'Room ids must be unique', path: ['rooms'] });
  const ids = new Set(h.devices.map((d) => d.id));
  if (ids.size !== h.devices.length)
    ctx.addIssue({ code: 'custom', message: 'Device ids must be unique', path: ['devices'] });
  h.devices.forEach(
    (d, i) =>
      !rooms.has(d.room) &&
      ctx.addIssue({ code: 'custom', message: `Unknown room "${d.room}"`, path: ['devices', i, 'room'] }),
  );
});

export type Kind = z.infer<typeof Kind>;
export type Style = z.infer<typeof Style>;
export type Actor = z.infer<typeof Actor>;
export type Wall = z.infer<typeof Wall>;
export type RoomConfig = z.infer<typeof RoomConfig>;
export type DeviceConfig = z.infer<typeof DeviceConfig>;
export type HomeDraft = z.infer<typeof HomeDraft>;
export type HomeConfig = z.infer<typeof HomeConfig>;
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
