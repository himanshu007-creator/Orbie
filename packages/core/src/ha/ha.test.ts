import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngine, type Engine } from '../engine.ts';
import type { HomeDraft } from '../schemas.ts';
import { HaClient, HaError, listCandidates } from './client.ts';
import { HaHome, classify } from './home.ts';
import { configFromImport } from './import.ts';
import { DEMO_TOKEN, createMockHub, type MockHub } from './mock.ts';

afterEach(() => vi.useRealTimers());

const clientFor = (hub: MockHub, token = DEMO_TOKEN) =>
  new HaClient({ url: 'http://homeassistant.local:8123', token, fetch: hub.fetch });

/** Imports everything the hub offers (locks and thermostats included) as a home, then connects to it. */
async function connect(hub: MockHub, live = () => false) {
  const client = clientFor(hub);
  const picks = (await listCandidates(client)).map((candidate) => ({
    candidate,
    name: candidate.name,
    room: candidate.area,
    protected: candidate.name === 'Freezer',
  }));
  const config: HomeDraft = configFromImport('My hub', picks);
  const home = new HaHome({ client, devices: config.devices, live, mock: hub, WebSocket: hub.WebSocket });
  await home.start();
  const engine: Engine = await createEngine(undefined, { home, secret: 's' });
  const idOf = (name: string) => config.devices.find((d) => d.name === name)!.id;
  return { client, config, home, engine, idOf };
}
const flush = async (e: Engine) => e.ledger.idle();

describe('event classification (the table in the docs)', () => {
  it('maps contexts to who did it', () => {
    expect(classify({ parent_id: null, user_id: null }, true)).toEqual({ actor: 'voice_agent' });
    expect(classify({ parent_id: 'abc', user_id: null }, false)).toMatchObject({ actor: 'automation' });
    expect(classify({ parent_id: null, user_id: 'u1' }, false)).toMatchObject({ actor: 'manual' });
    expect(classify({ parent_id: null, user_id: null }, false)).toEqual({ actor: 'unknown' });
    expect(classify(undefined, false)).toEqual({ actor: 'unknown' });
  });
});

describe('the Home Assistant client', () => {
  it('says what went wrong in plain words', async () => {
    const hub = createMockHub();
    await expect(clientFor(hub, 'wrong').ping()).rejects.toMatchObject({ code: 'unauthorized' });
    const dead = new HaClient({
      url: 'http://nowhere.invalid',
      token: 'x',
      fetch: (async () => Promise.reject(new Error('down'))) as typeof fetch,
    });
    await expect(dead.ping()).rejects.toBeInstanceOf(HaError);
    await expect(dead.ping()).rejects.toMatchObject({ code: 'unreachable' });
  });

  it('lists candidates with areas, lights and switches selected, locks and thermostats not', async () => {
    const found = await listCandidates(clientFor(createMockHub()));
    expect(found).toHaveLength(14);
    expect(found.find((c) => c.name === 'Grow lights')).toMatchObject({
      area: 'Basement',
      kind: 'plug',
      style: 'grow',
      selected: true,
    });
    expect(found.find((c) => c.kind === 'lock')?.selected).toBe(false);
    expect(found.find((c) => c.kind === 'climate')?.selected).toBe(false);
    expect(found.filter((c) => c.kind === 'light').every((c) => c.selected)).toBe(true);
  });

  it('puts entities without an area in a room called Home', async () => {
    const hub = createMockHub({ entities: [{ entity_id: 'light.porch', state: 'off', name: 'Porch' }] });
    expect((await listCandidates(clientFor(hub)))[0]).toMatchObject({ area: 'Home' });
  });
});

describe('preview mode (the default for a real home)', () => {
  it('records a dry-run receipt and makes zero service calls', async () => {
    const hub = createMockHub();
    const { engine, idOf, home } = await connect(hub);
    expect(home.dry).toBe(true);
    const plan = await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {});
    const { receipt } = await engine.act(plan.plan_id);
    expect(hub.calls).toHaveLength(0);
    expect(receipt).toMatchObject({ kind: 'action', dry: true, evidence: 'C' });
    expect(receipt.changes).toEqual([{ id: idOf('Kitchen light strip'), from: 'on', to: 'off' }]);
    expect(home.state.get(idOf('Kitchen light strip'))).toBe('on');
    expect(await engine.ledger.verify()).toMatchObject({ ok: true });
  });

  it('refuses to undo a dry run, because nothing changed', async () => {
    const { engine } = await connect(createMockHub());
    await engine.act((await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id);
    await expect(engine.undo()).resolves.toMatchObject({ conflicts: [] });
  });
});

describe('live mode', () => {
  it('lets the same command through right after a preview, once live control is armed', async () => {
    const hub = createMockHub();
    let live = false;
    const { engine } = await connect(hub, () => live);
    const first = await engine.act(
      (await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id,
    );
    expect(first.receipt.dry).toBe(true);
    live = true;
    const again = await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {});
    expect(again.verdict).toBe('allow');
    const second = await engine.act(again.plan_id);
    expect(second).toMatchObject({ collapsed: false, receipt: { evidence: 'A' } });
    expect(hub.calls).toHaveLength(1);
  });

  it('calls the service, gets evidence A, and does not log its own echo as a ghost', async () => {
    const hub = createMockHub();
    let live = false;
    const { engine, idOf } = await connect(hub, () => live);
    live = true;
    const { receipt } = await engine.act(
      (await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id,
    );
    expect(hub.calls).toEqual([{ domain: 'light', service: 'turn_off', entity_id: 'light.kitchen_light_strip' }]);
    expect(receipt).toMatchObject({ evidence: 'A' });
    expect(receipt.dry).toBeUndefined();
    expect(receipt.changes[0]).toMatchObject({ id: idOf('Kitchen light strip'), to: 'off' });
    await flush(engine);
    expect(engine.ledger.items).toHaveLength(1);
  });

  it('still needs hold-to-confirm to unlock a door', async () => {
    const { engine } = await connect(createMockHub(), () => true);
    const plan = await engine.plan({ action: 'unlock', target_text: 'front door lock' }, {});
    expect(plan.verdict).toBe('confirm');
    await expect(engine.act(plan.plan_id)).rejects.toThrow('Confirmation required');
  });

  it('undoes a live action by calling the service back', async () => {
    const hub = createMockHub();
    const { engine } = await connect(hub, () => true);
    await engine.act((await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id);
    const u = await engine.undo();
    expect(u.receipt).toMatchObject({ kind: 'undo', evidence: 'A' });
    expect(hub.calls.map((c) => c.service)).toEqual(['turn_off', 'turn_on']);
  });
});

describe('what happens outside Receipts', () => {
  it('records manual and automation changes as evidence B and unknown ones as ?', async () => {
    const hub = createMockHub();
    const { engine, idOf } = await connect(hub);
    hub.simulate('light.hallway_lamp', 'off', 'manual');
    hub.simulate('light.bedside_lamp', 'off', 'automation');
    hub.simulate('light.basement_light', 'off', 'unknown');
    await flush(engine);
    const by = (name: string) => engine.ledger.items.find((r) => r.changes[0]!.id === idOf(name))!;
    expect(by('Hallway lamp')).toMatchObject({ actor: 'manual', evidence: 'B' });
    expect(by('Bedside lamp')).toMatchObject({ actor: 'automation', evidence: 'B' });
    expect(by('Basement light')).toMatchObject({ actor: 'unknown', evidence: '?' });
  });

  it('finds the cycle in a hub that toggles a light every hour (the same detector as the simulated home)', async () => {
    const hub = createMockHub();
    const { engine } = await connect(hub);
    for (let i = 0; i < 6; i++) {
      engine.clock.advance(60 * 60_000);
      hub.simulate('light.hallway_lamp', i % 2 ? 'on' : 'off', 'unknown');
    }
    await flush(engine);
    expect((await engine.ghosts(24 * 60))[0]).toMatchObject({ count: 6, cycle: { periodMin: 60 } });
  });

  it('picks up changes it missed while disconnected, on reconnect', async () => {
    vi.useFakeTimers();
    const hub = createMockHub();
    const { engine, home } = await connect(hub);
    (home as unknown as { socket: { close(): void } }).socket.close();
    hub.simulate('light.hallway_lamp', 'off', 'unknown');
    await flush(engine);
    expect(engine.ledger.items).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1100);
    await flush(engine);
    expect(engine.ledger.items).toHaveLength(1);
    expect(engine.ledger.items[0]).toMatchObject({ actor: 'unknown', evidence: '?' });
  });
});

describe('the Playground on a real hub', () => {
  it('only works on the simulated hub', async () => {
    const hub = createMockHub();
    const client = clientFor(hub);
    const [first] = await listCandidates(client);
    const config = configFromImport('x', [
      { candidate: first!, name: first!.name, room: first!.area, protected: false },
    ]);
    const home = new HaHome({ client, devices: config.devices, live: () => false, WebSocket: hub.WebSocket });
    await expect(home.set(config.devices[0]!.id, 'off', { actor: 'unknown' })).rejects.toThrow('simulated hub');
  });
});
