import express from 'express';
import type { AddressInfo } from 'node:net';
import {
  DEMO_TOKEN,
  LIVE_PHRASE,
  configFromImport,
  createEngine,
  createMockHub,
  listCandidates,
  HaClient,
} from '@receipts/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createHa } from './ha.ts';

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((c) => c()));

async function serve(env: { LIVE?: string; HA_URL?: string; HA_TOKEN?: string }) {
  const hub = createMockHub();
  const ha = createHa({ HA_URL: 'http://ha.test:8123', HA_TOKEN: DEMO_TOKEN, ...env }, hub.fetch);
  const server = express().use(ha.router()).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  closers.push(() => server.close());
  return { hub, ha, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}
const live = (base: string, body: unknown) =>
  fetch(`${base}/api/ha/live`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('Home Assistant on the server', () => {
  it('lists importable entities and never sends the token to the page', async () => {
    const { base } = await serve({ LIVE: '1' });
    const body = await (await fetch(`${base}/api/ha/entities`)).text();
    expect(JSON.parse(body).entities).toHaveLength(14);
    const status = await (await fetch(`${base}/api/ha/status`)).text();
    expect(body + status).not.toContain(DEMO_TOKEN);
  });

  it('says plainly when nothing is configured or the token is wrong', async () => {
    expect((await fetch(`${(await serve({ HA_URL: '' })).base}/api/ha/entities`)).status).toBe(404);
    expect((await fetch(`${(await serve({ HA_TOKEN: 'wrong' })).base}/api/ha/entities`)).status).toBe(401);
  });

  it('refuses live control unless LIVE=1 and the phrase is typed exactly', async () => {
    const off = await serve({});
    expect((await live(off.base, { phrase: LIVE_PHRASE })).status).toBe(403);
    const on = await serve({ LIVE: '1' });
    expect((await live(on.base, { phrase: 'yes' })).status).toBe(400);
    expect(on.ha.armed).toBe(false);
    expect((await live(on.base, { phrase: LIVE_PHRASE })).status).toBe(200);
    expect(on.ha.armed).toBe(true);
    await live(on.base, { on: false });
    expect(on.ha.armed).toBe(false);
  });

  it('builds a preview home by default: acting records a dry run and calls nothing', async () => {
    const { ha, hub } = await serve({ LIVE: '1' });
    const picks = (
      await listCandidates(new HaClient({ url: 'http://ha.test:8123', token: DEMO_TOKEN, fetch: hub.fetch }))
    )
      .filter((c) => c.selected)
      .map((candidate) => ({ candidate, name: candidate.name, room: candidate.area, protected: false }));
    const home = await ha.build(configFromImport('x', picks));
    const engine = await createEngine(undefined, { home });
    const { receipt } = await engine.act(
      (await engine.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id,
    );
    expect(receipt).toMatchObject({ dry: true, evidence: 'C' });
    expect(hub.calls).toHaveLength(0);
  });
});
