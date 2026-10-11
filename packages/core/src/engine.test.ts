import { describe, expect, it } from 'vitest';
import { hourlyPhantom, manual, automation } from './chaos.ts';
import { Clock } from './clock.ts';
import { createEngine } from './engine.ts';
import { scanGhosts } from './ghosts.ts';
import { memoryStorage } from './storage.ts';

const T0 = Date.UTC(2026, 9, 12, 22, 0, 0);
const mk = () => createEngine(memoryStorage(), { clock: new Clock(() => T0), secret: 'test-secret' });

describe('engine plan and act', () => {
  it('writes exactly one receipt for plan then act', async () => {
    const e = await mk();
    const p = await e.plan(
      { action: 'off', target_text: 'bedroom lights' },
      { room: 'bedroom', utterance: 'bedroom lights off' },
    );
    expect(e.ledger.items).toHaveLength(0);
    const { receipt: r } = await e.act(p.plan_id);
    expect(e.ledger.items).toHaveLength(1);
    expect(r).toMatchObject({ kind: 'action', evidence: 'A', utterance: 'bedroom lights off' });
    expect(e.home.state.get('light.br_ceiling')).toBe('off');
  });

  it('requires the confirm token for a confirm verdict', async () => {
    const e = await mk();
    const p = await e.plan({ action: 'off', target_text: 'everything' }, {});
    expect(p.verdict).toBe('confirm');
    await expect(e.act(p.plan_id)).rejects.toThrow('Confirmation required');
    await expect(e.act(p.plan_id, 'forged')).rejects.toThrow('Confirmation required');
    expect((await e.act(p.plan_id, p.confirm_token)).receipt).toMatchObject({ kind: 'action' });
    expect(e.home.state.get('plug.bs_freezer')).toBe('on');
  });

  it('rejects a reused plan and an expired plan', async () => {
    const e = await mk();
    const p = await e.plan({ action: 'on', target_text: 'hallway lamp' }, {});
    await e.act(p.plan_id);
    await expect(e.act(p.plan_id)).rejects.toThrow('already used');
    const q = await e.plan({ action: 'off', target_text: 'hallway lamp' }, {});
    e.clock.advance(6 * 60_000);
    await expect(e.act(q.plan_id)).rejects.toThrow('expired');
  });

  it('collapses a repeated command into the first receipt', async () => {
    const e = await mk();
    for (let i = 0; i < 3; i++)
      await e.act((await e.plan({ action: 'off', target_text: 'bedroom lights' }, { room: 'bedroom' })).plan_id);
    expect(e.ledger.items.filter((r) => r.kind === 'action')).toHaveLength(1);
  });

  it('refuses when nothing matches', async () => {
    const e = await mk();
    const p = await e.plan({ action: 'on', target_text: 'the moon' }, {});
    expect(p.verdict).toBe('block');
    expect((await e.act(p.plan_id)).receipt).toMatchObject({ kind: 'refusal' });
  });
});

describe('engine undo', () => {
  it('restores the prior states and links to the action', async () => {
    const e = await mk();
    const before = new Map(e.home.state);
    const { receipt: a } = await e.act(
      (await e.plan({ action: 'off', target_text: 'bedroom lights' }, { room: 'bedroom' })).plan_id,
    );
    const u = await e.undo();
    expect(u.receipt).toMatchObject({ kind: 'undo', linkedTo: a.id, evidence: 'A' });
    expect(e.home.state).toEqual(before);
    await expect(e.undo(a.id)).rejects.toThrow('not an action');
  });

  it('reports conflicts and writes nothing when state changed since', async () => {
    const e = await mk();
    await e.act((await e.plan({ action: 'off', target_text: 'bedroom lights' }, { room: 'bedroom' })).plan_id);
    manual(e.home, 'light.br_bedside');
    const u = await e.undo();
    expect(u.receipt).toBeUndefined();
    expect(u.conflicts).toEqual([{ id: 'light.br_bedside', expected: 'off', actual: 'on' }]);
    expect(e.ledger.items.filter((r) => r.kind === 'undo')).toHaveLength(0);
  });
});

describe('engine why and ghosts', () => {
  it('stays unknown for an unattributed change and never names a cause', async () => {
    const e = await mk();
    e.clock.advance(4 * 3600_000);
    e.home.set('light.hall_lamp', 'on', { actor: 'unknown' });
    const w = await e.why('hallway lamp');
    expect(w.answerability).toBe('unknown');
    expect(w.facts.join(' ')).not.toMatch(/asked|requested/i);
  });

  it('attributes an automation change and quotes only ledger facts', async () => {
    const e = await mk();
    automation(e.home, 'light.lr_lamp', 'routine: evening');
    const w = await e.why('living room lamp');
    expect(w.answerability).toBe('attributed');
    expect(w.facts).toEqual([expect.stringContaining('routine: evening')]);
  });

  it('reports no_activity when nothing was recorded', async () => {
    expect((await (await mk()).why('hallway lamp')).answerability).toBe('no_activity');
  });

  it('finds the 60 minute cycle in eight injected toggles', async () => {
    const e = await mk();
    hourlyPhantom(e.home, e.clock, 'light.hall_lamp');
    const [g] = await e.ghosts(24 * 60);
    expect(g).toMatchObject({ id: 'light.hall_lamp', count: 8 });
    expect(Math.abs(g!.cycle!.periodMin - 60)).toBeLessThanOrEqual(2);
    expect((await e.why('hallway lamp')).cycle).toBeDefined();
  });

  it('finds no cycle in irregular timestamps', async () => {
    const e = await mk();
    for (const gap of [3, 47, 11, 160, 5, 90]) {
      e.clock.advance(gap * 60_000);
      e.home.set('light.hall_lamp', e.home.state.get('light.hall_lamp') === 'on' ? 'off' : 'on', { actor: 'unknown' });
    }
    await e.ledger.idle();
    expect(scanGhosts(e.ledger.items, 0)[0]!.cycle).toBeUndefined();
  });

  it('without a device, explains the latest receipt', async () => {
    const e = await mk();
    e.home.set('light.hall_lamp', 'on', { actor: 'unknown' });
    expect((await e.why()).answerability).toBe('unknown');
  });
});
