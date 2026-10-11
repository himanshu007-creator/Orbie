import { describe, expect, it } from 'vitest';
import { rng } from './chaos.ts';
import { Clock } from './clock.ts';
import { createBrain } from './brain.ts';
import { createEngine } from './engine.ts';
import { TOOLS, localClient } from './tools.ts';

const T0 = Date.UTC(2026, 9, 12, 22, 0, 0);
const mk = async () => {
  const engine = await createEngine(undefined, { clock: new Clock(() => T0), secret: 's' });
  return { engine, client: localClient(engine) };
};

describe('tool registry', () => {
  it('declares the 7 tools once', () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      'home_find',
      'home_plan',
      'home_act',
      'receipts_why',
      'receipts_timeline',
      'receipts_undo',
      'ghosts_scan',
    ]);
  });

  it('runs plan, act, timeline and undo with the grow plug fenced', async () => {
    const { client } = await mk();
    const plan = await client.call('home_plan', { action: 'off', target_text: 'lights off', origin_room: 'bedroom' });
    expect(plan.excluded).toContainEqual({ id: 'plug.bs_grow', reason: 'protected' });
    expect(plan.speakable).toContain('Fenced off: Grow lights');
    const { receipt } = await client.call('home_act', { plan_id: plan.plan_id });
    expect(receipt.excluded.length).toBeGreaterThan(0);
    expect((await client.call('receipts_timeline', {})).chain).toEqual({ ok: true, count: 1 });
    expect((await client.call('receipts_undo', {})).restored).toHaveLength(2);
  });

  it('rejects bad input like the MCP layer would', async () => {
    const { client } = await mk();
    await expect(client.call('home_plan', { action: 'explode' as never, target_text: 'x' })).rejects.toThrow();
  });
});

describe('why is grounded in the ledger', () => {
  it.each(Array.from({ length: 20 }, (_, i) => i))('fixture %i', async (seed) => {
    const { engine } = await mk();
    const random = rng(seed + 1);
    const known = random() < 0.5;
    for (let i = 0; i < 1 + Math.floor(random() * 4); i++) {
      engine.clock.advance(Math.floor(random() * 5) * 60_000);
      engine.home.set(
        'light.hall_lamp',
        i % 2 ? 'off' : 'on',
        known ? { actor: 'automation', ref: `routine ${seed}` } : { actor: 'unknown' },
      );
    }
    const w = await engine.why('hallway lamp');
    expect(w.answerability).toBe(known ? 'attributed' : 'unknown');
    const times = engine.ledger.items.map((r) => r.ts.slice(11, 16));
    expect(w.facts).toHaveLength(engine.ledger.items.length);
    w.facts.forEach((f, i) => expect(f).toContain(times[i]!));
    expect(w.facts.join(' ')).not.toMatch(/you asked/i);
  });
});

describe('why with a false premise', () => {
  it('says so when asked why a device turned on but the record shows it turning off', async () => {
    const { client, engine } = await mk();
    const brain = createBrain(client);
    await brain.say('lights off', 'bedroom');
    const reply = await brain.say('why did the bedroom ceiling light turn on?', 'bedroom');
    expect(reply.text).toMatch(/no record of Bedroom ceiling light turning on/i);
    expect(reply.text).toMatch(/turned off/);
    expect((await brain.say('why did the bedroom ceiling light turn off?', 'bedroom')).text).toMatch(
      /Here is what the record shows/,
    );
    expect(engine.ledger.items).toHaveLength(1);
  });

  it('with nothing recent, points at the last record or says there is none', async () => {
    const { client } = await mk();
    const brain = createBrain(client);
    expect((await brain.say('why did the hallway lamp turn on?', 'bedroom')).text).toMatch(/no earlier receipts/);
  });
});
