import { DEVICES, createBrain, createEngine, localClient, type ToolClient } from '@receipts/core';
import { describe, expect, it } from 'vitest';
import { createAiBrain } from './brain.ts';
import { compact, estimateTokens, chatTools } from './compact.ts';
import { drained, energy, isLow, noteEnergy } from './energy.ts';
import { guard } from './guard.ts';
import { ghostPlotSchema, hauntable, plotGhost, presetFor } from './ghostPlot.ts';
import type { Llm, Msg } from './llm.ts';

const call = (name: string, args: object, id = 'c1'): Msg => ({
  role: 'assistant',
  tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }],
});
const say = (content: string): Msg => ({ role: 'assistant', content });

/** A scripted model: each call to it returns the next message and records what it was shown. */
const scripted = (...replies: Msg[]) => {
  const seen: Msg[][] = [];
  const llm: Llm = async (messages) => {
    seen.push(structuredClone(messages));
    return replies[seen.length - 1] ?? say('done');
  };
  return { llm, seen };
};
const setup = async (llm: Llm) => {
  const engine = await createEngine(undefined, { secret: 's' });
  const calls: string[] = [];
  const raw = localClient(engine);
  const client: ToolClient = { call: async (name, args) => (calls.push(name), raw.call(name, args)) };
  const rules = createBrain(client);
  return { engine, calls, rules, ai: createAiBrain({ rules, client, llm }) };
};

describe('compaction', () => {
  it('never emits a confirm_token, even when the result carries one', () => {
    const out = {
      speakable: 'ok',
      plan_id: 'p1',
      needs_confirmation: true,
      confirm_token: 'SECRET',
      hits: [{ why: 'x' }],
    };
    expect(compact(out)).not.toContain('SECRET');
    expect(compact(out)).not.toContain('confirm_token');
    expect(JSON.parse(compact(out))).toEqual({ speakable: 'ok', plan_id: 'p1', needs_confirmation: true });
  });

  it('offers the model no way to send a token', () => {
    expect(JSON.stringify(chatTools())).not.toContain('confirm_token');
  });

  it('keeps all seven tool definitions within 700 tokens', () => {
    expect(chatTools()).toHaveLength(7);
    expect(estimateTokens(chatTools())).toBeLessThanOrEqual(700);
  });
});

describe('guard', () => {
  it('rejects numbers and times that the facts do not contain', () => {
    expect(guard('It switched on at 2:14.', 'Hallway lamp changed 8 times')).toBe(false);
    expect(guard('It changed 8 times.', 'Hallway lamp changed 8 times')).toBe(true);
    expect(guard('Lights are off, cosy.', '')).toBe(true);
  });
  it('rejects "you asked" without a source in the facts', () => {
    expect(guard('You asked me to.', 'No cause recorded')).toBe(false);
    expect(guard('You asked me to.', 'after "you asked" lights off')).toBe(true);
  });
});

describe('ghost plots', () => {
  const ids = hauntable(DEVICES).map((d) => d.id) as [string, ...string[]];
  const PRESET = presetFor(DEVICES);

  it('rejects unknown device ids and out-of-range periods', () => {
    const ok = {
      id: 'light.k_strip',
      periodMin: 45,
      count: 6,
      title: 'Kitchen Poltergeist',
      story: 'Craves 3 AM snacks.',
    };
    const schema = ghostPlotSchema(ids);
    expect(schema.safeParse(ok).success).toBe(true);
    expect(schema.safeParse({ ...ok, id: 'light.nope' }).success).toBe(false);
    expect(schema.safeParse({ ...ok, periodMin: 5 }).success).toBe(false);
  });

  it('never haunts a lock or a protected device', () => {
    expect(ids).not.toContain('lock.front');
    expect(ids).not.toContain('plug.bs_freezer');
    expect(ids).not.toContain('plug.bs_grow');
  });

  it('falls back to the preset for invalid or unsafe plots', async () => {
    const bad: Llm = async () => say('not json');
    const lock: Llm = async () =>
      say(JSON.stringify({ id: 'lock.front', periodMin: 60, count: 6, title: 't', story: 's' }));
    expect(await plotGhost(bad, DEVICES)).toEqual(PRESET);
    expect(await plotGhost(lock, DEVICES)).toEqual(PRESET);
    expect(await plotGhost(undefined, DEVICES)).toEqual(PRESET);
  });

  it('says what to do when a home has nothing safe to haunt', () => {
    expect(() => presetFor(DEVICES.filter((d) => d.kind === 'lock'))).toThrow('Add a light');
  });
});

describe('energy', () => {
  it('goes low from header numbers and recovers after the reset', () => {
    noteEnergy({ remainingTokens: 400, resetMs: 5000 }, undefined, 1000);
    expect(isLow(2000)).toBe(true);
    expect(isLow(7000)).toBe(false);
    drained(1000, 10_000);
    expect(isLow(10_500)).toBe(true);
    energy.set({ remaining: 6000, limit: 6000, resetAt: 0, used: [] });
  });
});

describe('ai brain', () => {
  it('answers rule matches without calling the model', async () => {
    const { llm, seen } = scripted();
    const { ai } = await setup(llm);
    const r = await ai.say('lights off', 'bedroom');
    expect(r.via).toBe('rules');
    expect(r.text).toContain('Left alone: Grow lights');
    expect(seen).toHaveLength(0);
  });

  it('turns "it is dark in the bedroom" into home_plan then home_act', async () => {
    const { llm, seen } = scripted(
      call('home_plan', { action: 'on', target_text: 'bedroom lights' }),
      call('home_act', { plan_id: 'filled below' }),
      say('Bright and cosy!'),
    );
    const { engine, calls, ai } = await setup(async (m, t, o) => {
      const reply = await llm(m, t, o);
      // The model reads plan_id from the tool message; here the script reads it back the same way.
      if (seen.length === 2) {
        const plan = JSON.parse(m.at(-1)!.content!) as { plan_id: string };
        return call('home_act', { plan_id: plan.plan_id });
      }
      return reply;
    });
    engine.home.set('light.br_ceiling', 'off', { actor: 'manual' });
    const r = await ai.say("it's way too dark in the bedroom", 'bedroom');
    expect(r.via).toBe('ai');
    expect(calls.filter((c) => c === 'home_plan' || c === 'home_act')).toEqual(['home_plan', 'home_act']);
    expect(engine.home.state.get('light.br_ceiling')).toBe('on');
  });

  it('never shows the model a confirm token and parks risky plans for the hold gesture', async () => {
    const { llm, seen } = scripted(call('home_plan', { action: 'off', target_text: 'everything' }));
    const { engine, ai } = await setup(llm);
    const r = await ai.say('power everything down, I am heading to bed', 'bedroom');
    expect(r.awaiting?.needs_confirmation).toBe(true);
    expect(r.text).toContain('confirm');
    expect(JSON.stringify(seen)).not.toContain(r.awaiting!.confirm_token!);
    expect(engine.ledger.items).toHaveLength(0);
    expect((await ai.confirm()).text).toContain('Done');
  });

  it('turns a model that calls home_act without a token into the confirm UI', async () => {
    const { engine, ai } = await setup(async (m) => {
      const planned = m.some((x) => x.role === 'tool');
      if (!planned) return call('home_plan', { action: 'off', target_text: 'everything' });
      return call('home_act', { plan_id: 'x', confirm_token: 'forged' });
    });
    // Park-on-plan already covers this path; the forged token must not be forwarded either way.
    const r = await ai.say('power everything down please', 'bedroom');
    expect(r.awaiting?.needs_confirmation).toBe(true);
    expect(engine.ledger.items).toHaveLength(0);
  });

  it('drops a forged confirm_token argument before it reaches the server', async () => {
    const { llm } = scripted(call('home_act', { plan_id: 'nope', confirm_token: 'forged' }), say('Could not.'));
    const { ai, engine } = await setup(llm);
    const r = await ai.say('do the thing', 'bedroom');
    expect(engine.ledger.items).toHaveLength(0);
    expect(r.awaiting).toBeUndefined();
  });

  it('replaces an invented number with the tool facts', async () => {
    const { llm } = scripted(call('ghosts_scan', {}), say('Spooky, it happened 99 times!'));
    const { ai } = await setup(llm);
    const r = await ai.say('anything weird lately', 'bedroom');
    expect(r.text).not.toContain('99');
  });
});
