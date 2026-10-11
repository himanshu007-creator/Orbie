import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { DEMO_CONFIG, createEngine, homeFromConfig, localClient, type HomeDraft } from '@receipts/core';
import { afterEach, describe, expect, it } from 'vitest';
import { homeRouter, loadHome } from './homeStore.ts';

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((c) => c()));

const setup = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'receipts-home-'));
  const file = join(dir, 'home.json');
  const engine = await createEngine(undefined, { home: homeFromConfig(DEMO_CONFIG) });
  const app = express().use(homeRouter(engine, { file, initial: DEMO_CONFIG, build: homeFromConfig }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  closers.push(() => server.close());
  return { dir, file, engine, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};
const put = (base: string, body: unknown) =>
  fetch(`${base}/api/home`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const withPorchLight = (): HomeDraft => ({
  ...DEMO_CONFIG,
  devices: [
    ...DEMO_CONFIG.devices,
    { id: 'light.porch', name: 'Porch light', kind: 'light', room: 'hallway', style: 'sconce' },
  ],
});

describe('/api/home', () => {
  it('serves the demo apartment until something is saved', async () => {
    const { base } = await setup();
    const { config } = (await (await fetch(`${base}/api/home`)).json()) as { config: HomeDraft };
    expect(config.name).toBe('Demo apartment');
    expect(config.devices).toHaveLength(14);
  });

  it('puts a new device in home_find and keeps old receipts verifiable', async () => {
    const { base, engine } = await setup();
    const client = localClient(engine);
    const plan = await client.call('home_plan', {
      action: 'off',
      target_text: 'bedroom lights',
      origin_room: 'bedroom',
    });
    await client.call('home_act', { plan_id: plan.plan_id });
    expect((await put(base, withPorchLight())).status).toBe(204);
    const found = await client.call('home_find', {});
    expect(found.devices.map((d) => d.id)).toContain('light.porch');
    expect(await engine.ledger.verify()).toMatchObject({ ok: true, count: 1 });
  });

  it('writes atomically and reloads the saved home on restart', async () => {
    const { base, file, dir } = await setup();
    await put(base, withPorchLight());
    expect(JSON.parse(await readFile(file, 'utf8')).devices).toHaveLength(15);
    expect(await readdir(dir)).toEqual(['home.json']);
    expect((await loadHome(file)).devices).toHaveLength(15);
  });

  it('rejects an invalid home and keeps the current one', async () => {
    const { base, file, engine } = await setup();
    const res = await put(base, {
      ...DEMO_CONFIG,
      devices: [{ id: 'Bad Id', name: 'x', kind: 'light', room: 'nowhere' }],
    });
    expect(res.status).toBe(400);
    expect(await loadHome(file)).toEqual(DEMO_CONFIG);
    expect(engine.find()).toHaveLength(14);
  });
});
