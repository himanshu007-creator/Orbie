import { describe, expect, it } from 'vitest';
import { createNaive } from './baseline.ts';
import { createBrain } from './brain.ts';
import { hourlyPhantom } from './chaos.ts';
import { Clock } from './clock.ts';
import { createEngine } from './engine.ts';
import { localClient } from './tools.ts';

const mk = async () => {
  const engine = await createEngine(undefined, { clock: new Clock(() => Date.UTC(2026, 9, 12, 22)), secret: 's' });
  return { engine, brain: createBrain(localClient(engine)) };
};

describe('rules brain', () => {
  it('acts on lights off, fences the grow plug, and undoes', async () => {
    const { engine, brain } = await mk();
    const r = await brain.say('lights off', 'bedroom');
    expect(r.text).toContain('Left alone: Grow lights');
    expect(engine.home.state.get('plug.bs_grow')).toBe('on');
    expect((await brain.say('undo that')).text).toContain('Undone');
  });

  it('asks before everything off, then acts on yes', async () => {
    const { engine, brain } = await mk();
    const ask = await brain.say('turn everything off');
    expect(ask.awaiting?.needs_confirmation).toBe(true);
    expect(engine.ledger.items).toHaveLength(0);
    expect((await brain.say('yes')).text).toContain('Done');
    expect(engine.home.state.get('plug.bs_freezer')).toBe('on');
  });

  it('answers honestly about a ghost, then finds the cycle', async () => {
    const { engine, brain } = await mk();
    hourlyPhantom(engine.home, engine.clock, 'light.hall_lamp');
    expect((await brain.say('why did the hallway lamp turn on at 2?')).text).toContain("I can't tell");
    expect((await brain.say('show ghosts')).text).toContain('about every 60 minutes');
  });

  it('turns a tool error into a reply instead of throwing', async () => {
    const { brain } = await mk();
    expect((await brain.say('why did you do that?')).text).toBe('Nothing is recorded yet');
  });
});

describe('naive baseline', () => {
  it('kills the grow plug and invents a cause', async () => {
    const { engine } = await mk();
    const naive = createNaive(engine.home);
    await naive.say('lights off');
    expect(engine.home.state.get('plug.bs_grow')).toBe('off');
    expect((await naive.say('why?')).text).toBe('You asked me to.');
  });
});
