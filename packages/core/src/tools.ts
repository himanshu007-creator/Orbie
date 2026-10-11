import * as z from 'zod/v4';
import type { Engine } from './engine.ts';
import { Action, Change, Cycle, Device, Excluded, Ghost, Hit, Power, Receipt, Verdict } from './schemas.ts';

export const VIEWS = ['receipt', 'timeline', 'ghosts', 'confirm'] as const;
export type View = (typeof VIEWS)[number];

const out = <T extends z.ZodRawShape>(shape: T) => z.object({ speakable: z.string(), ...shape });
const Target = z.object({ id: z.string(), name: z.string(), to: Power });
const Conflict = z.object({ id: z.string(), expected: Power, actual: Power });
// Out-of-room lights are routine; only protected devices are worth saying out loud.
const protectedNames = (e: Engine, xs: z.infer<typeof Excluded>[]) =>
  xs.filter((x) => x.reason === 'protected').map((x) => e.nameOf(x.id));
const minutes = (fallback: number) => z.number().int().positive().default(fallback);

export interface Tool<N extends string, I extends z.ZodObject, O extends z.ZodObject> {
  name: N;
  description: string;
  view?: View;
  readOnly: boolean;
  input: I;
  output: O;
  run(engine: Engine, args: z.output<I>): Promise<z.input<O>>;
}
const defineTool = <N extends string, I extends z.ZodObject, O extends z.ZodObject>(t: Tool<N, I, O>) => t;

export const TOOLS = [
  defineTool({
    name: 'home_find',
    readOnly: true,
    description:
      'List the devices in the home with their room, state and special abilities (for example the coffee maker can brew). Call it before claiming the home can do something, or when the user asks what you can control.',
    input: z.object({
      query: z.string().optional().describe('Words such as "kitchen" or "lights"; omit for everything'),
    }),
    output: out({ devices: z.array(Device.extend({ state: Power })) }),
    run: async (e, { query }) => {
      const devices = e.find(query);
      return {
        speakable: e.say.found(devices.map((d) => (d.caps ? `${d.name} (can ${d.caps.join(', ')})` : d.name))),
        devices,
      };
    },
  }),
  defineTool({
    name: 'home_plan',
    view: 'confirm',
    readOnly: true,
    description:
      "Always call before changing a device. Changes nothing. Pass the user's exact words as `utterance` and the speaker's room as `origin_room`. If `needs_confirmation` is true, ask using `speakable`, then call `home_act` with `confirm_token`.",
    input: z.object({
      action: Action,
      target_text: z.string().describe('What to act on, in the user\'s words, e.g. "lights" or "everything"'),
      utterance: z.string().optional(),
      origin_room: z.string().optional(),
    }),
    output: out({
      plan_id: z.string(),
      verdict: Verdict,
      needs_confirmation: z.boolean(),
      targets: z.array(Target),
      excluded: z.array(Excluded),
      hits: z.array(Hit),
      confirm_token: z.string().optional(),
    }),
    run: async (e, a) => {
      const p = await e.plan(a, { utterance: a.utterance, room: a.origin_room });
      const targets = p.targets.map((t) => ({ id: t.device.id, name: t.device.name, to: t.to }));
      const why = p.hits.map((h) => h.why);
      const speakable =
        p.verdict === 'confirm'
          ? e.say.needsConfirm(targets.length, why)
          : p.verdict === 'block'
            ? e.say.blocked(why.join('; '))
            : p.verdict === 'collapse'
              ? e.say.duplicate()
              : e.say.ready(
                  targets[0]!.to,
                  targets.map((t) => t.name),
                  protectedNames(e, p.excluded),
                );
      return { speakable, ...p, targets, needs_confirmation: p.verdict === 'confirm' };
    },
  }),
  defineTool({
    name: 'home_act',
    view: 'receipt',
    readOnly: false,
    description:
      'Carry out a plan from home_plan and print its receipt. Pass `confirm_token` only after the user agreed to a plan that needed confirmation. Plans are single use and expire after 5 minutes.',
    input: z.object({ plan_id: z.string(), confirm_token: z.string().optional() }),
    output: out({ receipt: Receipt, collapsed: z.boolean() }),
    run: async (e, { plan_id, confirm_token }) => {
      const { receipt, collapsed } = await e.act(plan_id, confirm_token);
      const speakable = collapsed
        ? e.say.duplicate()
        : receipt.kind === 'refusal'
          ? e.say.blocked(receipt.ref ?? 'Policy refused it')
          : e.say.acted(
              receipt.changes[0]!.to,
              receipt.changes.map((c) => e.nameOf(c.id)),
              protectedNames(e, receipt.excluded),
            );
      return { speakable, receipt, collapsed };
    },
  }),
  defineTool({
    name: 'receipts_why',
    view: 'timeline',
    readOnly: true,
    description:
      'Explain why a device changed, using only the ledger. Call when the user asks "why did that happen" or "who did that". If the answer is unknown, say so; never guess a cause. Omit `device` to explain the latest recorded change.',
    input: z.object({
      device: z.string().optional().describe('Device name or description, e.g. "hallway lamp"'),
      around: z.iso.datetime().optional().describe('When the change happened; defaults to now'),
      window_minutes: z.number().int().positive().optional(),
      claimed_change: Power.optional().describe(
        'What the user says happened, e.g. "on" for "why did it turn on". The answer says so when the record shows something else.',
      ),
    }),
    output: out({
      device_id: z.string(),
      answerability: z.enum(['attributed', 'partial', 'unknown', 'no_activity']),
      facts: z.array(z.string()),
      cycle: Cycle.optional(),
    }),
    run: async (e, a) => {
      const w = await e.why(a.device, a.around, a.window_minutes, a.claimed_change);
      const answer =
        w.answerability === 'attributed'
          ? e.say.whyAttributed(w.facts.slice(-3))
          : w.answerability === 'partial'
            ? e.say.whyPartial(w.facts.slice(-3))
            : w.answerability === 'unknown'
              ? e.say.whyUnknown()
              : e.say.whyNoActivity(e.nameOf(w.id), w.earlier);
      const base = w.contradicted
        ? `${e.say.whyPremise(e.nameOf(w.id), a.claimed_change!, w.contradicted)} ${answer}`
        : answer;
      const cycle = w.cycle ? ` It keeps changing about every ${w.cycle.periodMin} minutes.` : '';
      return {
        speakable: base + cycle,
        device_id: w.id,
        answerability: w.answerability,
        facts: w.facts,
        cycle: w.cycle,
      };
    },
  }),
  defineTool({
    name: 'receipts_timeline',
    view: 'timeline',
    readOnly: true,
    description:
      'Show recent receipts (newest last, at most 50) and whether the hash chain still verifies. Call when the user asks what happened or what you did.',
    input: z.object({ window_minutes: minutes(1440), device_id: z.string().optional() }),
    output: out({
      receipts: z.array(Receipt),
      chain: z.object({ ok: z.boolean(), count: z.number().optional(), at: z.string().optional() }),
    }),
    run: async (e, a) => {
      const t = await e.timeline(a.window_minutes, a.device_id);
      return { speakable: e.say.timeline(t.receipts.length, t.chain.ok), ...t };
    },
  }),
  defineTool({
    name: 'receipts_undo',
    view: 'receipt',
    readOnly: false,
    description:
      'Undo the latest action, or the action receipt named by `receipt_id`. Refuses and reports conflicts if a device changed since. Call when the user says "undo that".',
    input: z.object({ receipt_id: z.string().optional() }),
    output: out({ receipt: Receipt.optional(), restored: z.array(Change), conflicts: z.array(Conflict) }),
    run: async (e, a) => {
      const u = await e.undo(a.receipt_id);
      const speakable = !u.target
        ? e.say.nothingToUndo()
        : u.conflicts.length
          ? e.say.undoConflict(u.conflicts.map((c) => e.nameOf(c.id)))
          : e.say.undone(u.receipt!.changes.map((c) => e.nameOf(c.id)));
      return { speakable, receipt: u.receipt, restored: u.receipt?.changes ?? [], conflicts: u.conflicts };
    },
  }),
  defineTool({
    name: 'ghosts_scan',
    view: 'ghosts',
    readOnly: true,
    description:
      'Find devices that changed with no known cause and detect repeating cycles. Call when the user reports lights or devices acting on their own.',
    input: z.object({ window_minutes: minutes(10_080) }),
    output: out({ ghosts: z.array(Ghost.extend({ name: z.string() })) }),
    run: async (e, a) => {
      const ghosts = (await e.ghosts(a.window_minutes)).map((g) => ({ ...g, name: e.nameOf(g.id) }));
      return {
        speakable: e.say.ghosts(ghosts.map((g) => ({ name: g.name, count: g.count, periodMin: g.cycle?.periodMin }))),
        ghosts,
      };
    },
  }),
] as const;

export type ToolName = (typeof TOOLS)[number]['name'];
type ByName<N extends ToolName> = Extract<(typeof TOOLS)[number], { name: N }>;
export type ToolIn<N extends ToolName> = z.input<ByName<N>['input']>;
export type ToolOut<N extends ToolName> = z.output<ByName<N>['output']>;

export interface ToolClient {
  call<N extends ToolName>(name: N, args: ToolIn<N>): Promise<ToolOut<N>>;
}

// Parsing on both sides gives the in-process client the same validation an MCP round trip would.
export const localClient = (engine: Engine): ToolClient => ({
  call: async (name, args) => {
    const t = TOOLS.find((x) => x.name === name)!;
    return t.output.parse(await t.run(engine, t.input.parse(args) as never)) as never;
  },
});
