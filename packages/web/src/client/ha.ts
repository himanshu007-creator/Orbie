import {
  DEMO_TOKEN,
  HaClient,
  HaError,
  HaHome,
  createMockHub,
  homeFromConfig,
  listCandidates,
  type Candidate,
  type HomeDraft,
  type HomeLike,
} from '@receipts/core';

export interface HaStatus {
  configured: boolean;
  url?: string;
  /** The server was started with LIVE=1, so live control can be turned on. */
  liveAllowed: boolean;
  live: boolean;
}
export interface HaLink {
  /** `demo` is the hub that lives inside this page; `server` is whatever HA_URL points at on the server. */
  kind: 'demo' | 'server';
  status(): Promise<HaStatus>;
  /** Tests the connection and lists what can be imported. Throws a plain-language error. */
  entities(creds?: { url: string; token: string }): Promise<Candidate[]>;
  setLive(on: boolean, phrase?: string): Promise<void>;
}

export const DEMO_URL = 'http://homeassistant.local:8123';

// The hosted demo cannot reach a hub inside someone's home, so it ships a stand-in that speaks the same protocol.
// It is the same adapter and the same code path as a real connection; only the far end is simulated.
const hub = createMockHub();
const demoClient = (creds?: { url: string; token: string }) => {
  if (creds && new URL(creds.url).host !== new URL(DEMO_URL).host)
    throw new HaError(
      'unreachable',
      `A page on the internet cannot reach ${creds.url} inside your home. Use the demo hub below, or run Orbie on your own computer (see Setup).`,
    );
  return new HaClient({ url: DEMO_URL, token: creds?.token ?? DEMO_TOKEN, fetch: hub.fetch });
};

export const demoLink: HaLink = {
  kind: 'demo',
  status: async () => ({ configured: true, url: DEMO_URL, liveAllowed: false, live: true }),
  entities: (creds) => listCandidates(demoClient(creds)),
  setLive: async () => {},
};

/** A home whose devices point at hub entities, driven through the same adapter a real hub would use. */
export async function buildDemoHome(config: HomeDraft): Promise<HomeLike> {
  if (!config.devices.some((d) => d.source)) return homeFromConfig(config);
  const home = new HaHome({
    client: demoClient(),
    devices: homeFromConfig(config).devices,
    // Nothing real sits behind the demo hub, so there is nothing to protect with preview mode.
    live: () => true,
    mock: hub,
    WebSocket: hub.WebSocket,
  });
  await home.start();
  return home;
}

const json = async <T>(r: Response) => {
  const body = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(body.error ?? `The server answered ${r.status}`);
  return body;
};
export const serverLink: HaLink = {
  kind: 'server',
  status: () => fetch('/api/ha/status').then((r) => json<HaStatus>(r)),
  entities: () =>
    fetch('/api/ha/entities')
      .then((r) => json<{ entities: Candidate[] }>(r))
      .then((b) => b.entities),
  setLive: (on, phrase) =>
    fetch('/api/ha/live', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on, phrase }),
    }).then((r) => json(r).then(() => undefined)),
};
