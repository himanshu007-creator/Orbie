import express, { Router } from 'express';
import {
  HaClient,
  HaError,
  HaHome,
  LIVE_PHRASE,
  homeFromConfig,
  listCandidates,
  type HomeDraft,
  type HomeLike,
} from '@receipts/core';

export interface HaEnv {
  HA_URL?: string;
  HA_TOKEN?: string;
  LIVE?: string;
}

/**
 * The only place that sees HA_TOKEN. The browser asks this server what it can import and whether live control is on;
 * it never receives the token. A real home starts in preview mode: live control needs LIVE=1 on the server and the
 * confirmation phrase typed in the app.
 */
export function createHa(env: HaEnv, fetchImpl?: typeof fetch) {
  const client =
    env.HA_URL && env.HA_TOKEN ? new HaClient({ url: env.HA_URL, token: env.HA_TOKEN, fetch: fetchImpl }) : undefined;
  const liveAllowed = env.LIVE === '1';
  let armed = false;
  const homes: HaHome[] = [];

  return {
    configured: !!client,
    liveAllowed,
    get armed() {
      return armed && liveAllowed;
    },
    /** A simulated home for a plain config, a Home Assistant home when devices point at entities and a hub is set. */
    async build(config: HomeDraft): Promise<HomeLike> {
      homes.splice(0).forEach((h) => h.stop());
      if (!client || !config.devices.some((d) => d.source)) return homeFromConfig(config);
      const home = new HaHome({ client, devices: homeFromConfig(config).devices, live: () => armed && liveAllowed });
      homes.push(home);
      await home.start();
      return home;
    },
    router() {
      const r = Router();
      const need = (res: express.Response) =>
        client
          ? client
          : void res.status(404).json({ error: 'No Home Assistant is configured: set HA_URL and HA_TOKEN' });
      r.get(
        '/api/ha/status',
        (_req, res) =>
          void res.json({ configured: !!client, url: env.HA_URL, liveAllowed, live: armed && liveAllowed }),
      );
      r.get('/api/ha/entities', async (_req, res) => {
        const c = need(res);
        if (!c) return;
        try {
          res.json({ entities: await listCandidates(c) });
        } catch (e) {
          const code = e instanceof HaError ? e.code : 'unreachable';
          res
            .status(code === 'unauthorized' ? 401 : 502)
            .json({ error: e instanceof Error ? e.message : String(e), code });
        }
      });
      r.post('/api/ha/live', express.json({ limit: 1024 }), (req, res) => {
        if (!liveAllowed)
          return void res.status(403).json({ error: 'Live control is off: set LIVE=1 on the server and restart' });
        const body = req.body as { on?: boolean; phrase?: string } | undefined;
        if (body?.on === false) armed = false;
        else if (body?.phrase === LIVE_PHRASE) armed = true;
        else return void res.status(400).json({ error: `Type "${LIVE_PHRASE}" to turn on live control` });
        res.json({ live: armed });
      });
      return r;
    },
  };
}
