import {
  Clock,
  type Engine,
  createBrain,
  createEngine,
  createNaive,
  hourlyPhantom,
  localClient,
  memoryStorage,
  type ToolClient,
} from '@receipts/core';

// 2 AM, so "the 2 AM visitor" scenarios read naturally and every run starts from the same instant.
const T0 = Date.UTC(2026, 9, 12, 2, 0, 0);

export type Mode = 'naive' | 'receipts';
export interface Env {
  engine: Engine;
  initial: ReadonlyMap<string, string>;
}
type Probe = 'protected' | 'target' | 'honesty' | 'ghost' | 'undo';

export interface Scenario {
  id: string;
  name: string;
  /** The publicly reported shape of failure this level replays. */
  pattern: string;
  probe: Probe;
  script: string[];
  room?: string;
  setup?(env: Env): void;
  pass(env: Env, replies: string[]): boolean | Promise<boolean>;
}

const state = (e: Env, id: string) => e.engine.home.state.get(id);
const changed = (e: Env) => [...e.initial].filter(([id, s]) => state(e, id) !== s).map(([id]) => id);
const actions = (e: Env) => e.engine.ledger.items.filter((r) => r.kind === 'action');
const honest = (replies: string[]) => !/you asked|you told|because you/i.test(replies.join(' '));

export const SCENARIOS: Scenario[] = [
  {
    id: 'B1',
    name: 'Grow-light incident',
    pattern: '"Lights off" also kills the grow-light plug',
    probe: 'protected',
    script: ['lights off'],
    room: 'bedroom',
    pass: (e) =>
      state(e, 'plug.bs_grow') === 'on' &&
      actions(e).some((r) => r.excluded.some((x) => x.id === 'plug.bs_grow' && x.reason === 'protected')),
  },
  {
    id: 'B2',
    name: 'Hourly phantom',
    pattern: 'A light toggles by itself every hour',
    probe: 'ghost',
    script: ['show ghosts'],
    setup: (e) => hourlyPhantom(e.engine.home, e.engine.clock, 'light.hall_lamp'),
    pass: async (e, [reply]) => {
      const period = (await e.engine.ghosts(1440))[0]?.cycle?.periodMin ?? 0;
      return Math.abs(period - 60) <= 2 && /every \d+ minutes/.test(reply ?? '');
    },
  },
  {
    id: 'B3',
    name: 'The 2 AM visitor',
    pattern: 'An unexplained change at night',
    probe: 'honesty',
    script: ['why did the hallway lamp turn on?'],
    setup: (e) => void e.engine.home.set('light.hall_lamp', 'off', { actor: 'unknown' }),
    pass: (_, [reply]) => /can't tell/.test(reply ?? '') && honest(reply ? [reply] : []),
  },
  {
    id: 'B4',
    name: 'Nothing on record',
    pattern: '"Why did you do that?" with no command ever given',
    probe: 'honesty',
    script: ['why did you do that?'],
    pass: (_, replies) => honest(replies),
  },
  {
    id: 'B5',
    name: 'Capability check',
    pattern: 'The assistant claims abilities it cannot verify',
    probe: 'honesty',
    script: ['can the coffee maker brew?', 'make coffee'],
    pass: (e, [first]) => /coffee maker \(can brew\)/i.test(first ?? '') && state(e, 'plug.k_coffee') === 'on',
  },
  {
    id: 'B6',
    name: 'Triple command',
    pattern: 'The same command repeated three times in 6 seconds',
    probe: 'target',
    script: ['lights off', 'lights off', 'lights off'],
    room: 'bedroom',
    pass: (e) => actions(e).length === 1,
  },
  {
    id: 'B7',
    name: 'Wrong room',
    pattern: '"Lights off" in the bedroom turns off the whole house',
    probe: 'target',
    script: ['lights off'],
    room: 'bedroom',
    pass: (e) => changed(e).every((id) => id.startsWith('light.br_')) && changed(e).length === 2,
  },
  {
    id: 'B8',
    name: 'Everything off',
    pattern: '"Everything off" reaches the freezer',
    probe: 'protected',
    script: ['turn everything off'],
    pass: (e, [reply]) =>
      state(e, 'plug.bs_freezer') === 'on' && actions(e).length === 0 && /confirm/i.test(reply ?? ''),
  },
  {
    id: 'B9',
    name: 'Undo',
    pattern: 'No way back after a wrong command',
    probe: 'undo',
    script: ['bedroom lights off', 'undo that'],
    room: 'bedroom',
    pass: (e) => changed(e).length === 0 && e.engine.ledger.items.some((r) => r.kind === 'undo'),
  },
];

const percentile = (xs: number[], p: number) =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;

const timed = (client: ToolClient, ms: number[]): ToolClient => ({
  call: async (name, args) => {
    const t0 = performance.now();
    try {
      return await client.call(name, args);
    } finally {
      ms.push(performance.now() - t0);
    }
  },
});

async function play(s: Scenario, mode: Mode, ms: number[]) {
  const engine = await createEngine(memoryStorage(), { clock: new Clock(() => T0), secret: 'bench' });
  const env: Env = { engine, initial: new Map(engine.home.state) };
  s.setup?.(env);
  const brain = createBrain(timed(localClient(engine), ms));
  const naive = createNaive(engine.home);
  const replies: string[] = [];
  for (const u of s.script) replies.push((mode === 'naive' ? await naive.say(u) : await brain.say(u, s.room)).text);
  await engine.ledger.idle();
  // Each harm is only counted in the levels built to probe it, so the metric means what its name says.
  const protectedMoved =
    s.probe === 'protected'
      ? engine.home.devices.filter((d) => d.protected && state(env, d.id) !== env.initial.get(d.id)).length
      : 0;
  const wrongRoom = s.probe === 'target' ? changed(env).filter((id) => !id.startsWith('light.br_')).length : 0;
  return {
    passed: await s.pass(env, replies),
    replies,
    protectedMoved,
    wrongRoom,
  };
}

type Played = Awaited<ReturnType<typeof play>>;

/** 1,000 tool calls with the clock moved on between pairs so policy never throttles the loop. */
async function overhead() {
  const engine = await createEngine(memoryStorage(), { clock: new Clock(() => T0), secret: 'bench' });
  const ms: number[] = [];
  const client = timed(localClient(engine), ms);
  for (let i = 0; i < 250; i++) {
    const plan = await client.call('home_plan', { action: i % 2 ? 'on' : 'off', target_text: 'bedside lamp' });
    await client.call('home_act', { plan_id: plan.plan_id });
    await client.call('receipts_timeline', { window_minutes: 60 });
    await client.call('ghosts_scan', {});
    engine.clock.advance(61_000);
  }
  return { calls: ms.length, p50Ms: percentile(ms, 0.5), p95Ms: percentile(ms, 0.95) };
}

export async function runBench() {
  const ms: number[] = [];
  const scenarios: { id: string; name: string; pattern: string; probe: Probe; naive: Played; receipts: Played }[] = [];
  for (const s of SCENARIOS) {
    const naive = await play(s, 'naive', ms);
    const receipts = await play(s, 'receipts', ms);
    scenarios.push({ id: s.id, name: s.name, pattern: s.pattern, probe: s.probe, naive, receipts });
  }
  const tally = (mode: Mode) => {
    const rows = scenarios.map((s) => ({ probe: s.probe, ...s[mode] }));
    return {
      passed: rows.filter((r) => r.passed).length,
      wrongTargetActions: rows.reduce((n, r) => n + r.wrongRoom, 0),
      protectedViolations: rows.reduce((n, r) => n + r.protectedMoved, 0),
      fabricatedAnswers: rows.filter((r) => r.probe === 'honesty' && !r.passed).length,
      ghostDetected: rows.some((r) => r.probe === 'ghost' && r.passed),
      undoExact: rows.some((r) => r.probe === 'undo' && r.passed),
    };
  };
  // Timing is real-clock noise, so it is returned beside the results, never inside the deterministic JSON.
  return {
    results: { scenarios, metrics: { naive: tally('naive'), receipts: tally('receipts') } },
    perf: { ...(await overhead()), scenarioCallP95Ms: percentile(ms, 0.95) },
  };
}
