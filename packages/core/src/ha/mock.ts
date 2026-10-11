import { DEMO_CONFIG } from '../templates.ts';
import type { HomeDraft } from '../schemas.ts';

// A tiny stand-in for a Home Assistant hub that speaks the real REST and WebSocket protocol, so the real adapter can
// be exercised end to end on a laptop (or in a browser) with nothing to buy and nothing at risk.

export interface HaContext {
  id: string;
  parent_id: string | null;
  user_id: string | null;
}
export interface MockEntity {
  entity_id: string;
  state: string;
  name: string;
  area?: string;
}
export interface HaState {
  entity_id: string;
  state: string;
  attributes: { friendly_name?: string };
  context: HaContext;
}
export interface ServiceCall {
  domain: string;
  service: string;
  entity_id: string;
}
export type ExternalKind = 'manual' | 'automation' | 'unknown';
export interface MockSocket {
  send(data: string): void;
}

export const DEMO_TOKEN = 'receipts-demo-token';
const OWNER = 'user-owner';

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
const DOMAIN = { light: 'light', plug: 'switch', lock: 'lock', climate: 'climate' } as const;
const START: Record<string, string> = { on: 'on', off: 'off', locked: 'locked', unlocked: 'unlocked' };

/** The demo apartment as Home Assistant entities with areas, so importing it rebuilds the same rooms. */
export function demoEntities(home: HomeDraft = DEMO_CONFIG): MockEntity[] {
  const area = new Map(home.rooms.map((r) => [r.id, r.name]));
  return home.devices.map((d) => ({
    entity_id: `${DOMAIN[d.kind]}.${slug(d.name)}`,
    name: d.name,
    area: area.get(d.room),
    state:
      d.kind === 'climate'
        ? d.initial === 'off'
          ? 'off'
          : 'heat'
        : (START[d.initial ?? (d.kind === 'lock' ? 'locked' : 'off')] ?? 'off'),
  }));
}

const SERVICES: Record<string, Record<string, string>> = {
  light: { turn_on: 'on', turn_off: 'off' },
  switch: { turn_on: 'on', turn_off: 'off' },
  lock: { lock: 'locked', unlock: 'unlocked' },
  climate: { turn_on: 'heat', turn_off: 'off' },
};

export function createMockHub(o: { token?: string; entities?: MockEntity[] } = {}) {
  const token = o.token ?? DEMO_TOKEN;
  const initial = o.entities ?? demoEntities();
  const entities = new Map<string, MockEntity & { context: HaContext }>();
  const calls: ServiceCall[] = [];
  const sockets = new Set<{ send(d: string): void; subscribed: number[] }>();
  let seq = 0;
  const ctx = (extra: Partial<HaContext> = {}): HaContext => ({
    id: `ctx${(++seq).toString(36).padStart(6, '0')}`,
    parent_id: null,
    user_id: null,
    ...extra,
  });
  const reset = () => {
    entities.clear();
    for (const e of initial) entities.set(e.entity_id, { ...e, context: ctx() });
  };
  reset();

  const asState = (e: MockEntity & { context: HaContext }): HaState => ({
    entity_id: e.entity_id,
    state: e.state,
    attributes: { friendly_name: e.name },
    context: e.context,
  });

  // Every subscriber gets the same event Home Assistant would send. Delivery is synchronous, which keeps a burst of
  // simulated changes in order and stamped with the moment they happened.
  const broadcast = (before: string, e: MockEntity & { context: HaContext }) => {
    const event = {
      event_type: 'state_changed',
      data: { entity_id: e.entity_id, old_state: { state: before }, new_state: asState(e) },
      context: e.context,
    };
    for (const s of sockets) for (const id of s.subscribed) s.send(JSON.stringify({ id, type: 'event', event }));
  };

  const change = (entity_id: string, state: string, context: HaContext) => {
    const e = entities.get(entity_id);
    if (!e) throw new Error(`Unknown entity ${entity_id}`);
    const before = e.state;
    e.state = state;
    e.context = context;
    if (before !== state) broadcast(before, e);
  };

  const authed = (headers: Record<string, string>) => headers.authorization === `Bearer ${token}`;
  const json = (status: number, body: unknown) => ({ status, body });

  /** The REST surface: `/api/`, `/api/states`, `/api/services/<domain>/<service>` and `/api/template`. */
  function rest(method: string, path: string, headers: Record<string, string>, body: unknown) {
    if (!authed(headers)) return json(401, { message: '401: Unauthorized' });
    if (method === 'GET' && path === '/api/') return json(200, { message: 'API running.' });
    if (method === 'GET' && path === '/api/states') return json(200, [...entities.values()].map(asState));
    const svc = path.match(/^\/api\/services\/([a-z_]+)\/([a-z_]+)$/);
    if (method === 'POST' && svc) {
      const [, domain, service] = svc as unknown as [string, string, string];
      const entity_id = (body as { entity_id?: string } | undefined)?.entity_id ?? '';
      const target = SERVICES[domain]?.[service];
      if (!target || !entities.has(entity_id)) return json(400, { message: 'Bad service call' });
      calls.push({ domain, service, entity_id });
      // The change carries the caller's own context id, which is how the adapter recognises its own actions.
      change(entity_id, target, ctx({ user_id: OWNER }));
      return json(200, [asState(entities.get(entity_id)!)]);
    }
    if (method === 'POST' && path === '/api/template') {
      const t = (body as { template?: string } | undefined)?.template ?? '';
      if (!t.includes('area_name')) return json(400, { message: 'Only the area template is supported' });
      const text = [...entities.values()].map((e) => `${e.entity_id}|${e.area ?? ''}`).join('\n');
      return { status: 200, body: text, text: true };
    }
    return json(404, { message: '404: Not Found' });
  }

  /** One WebSocket connection: auth, then `subscribe_events`. */
  function attach(socket: MockSocket) {
    const conn = { send: (d: string) => socket.send(d), subscribed: [] as number[] };
    let ok = false;
    queueMicrotask(() => socket.send(JSON.stringify({ type: 'auth_required', ha_version: 'mock' })));
    return {
      receive(raw: string) {
        const m = JSON.parse(raw) as { type: string; id?: number; access_token?: string };
        if (m.type === 'auth') {
          ok = m.access_token === token;
          socket.send(JSON.stringify({ type: ok ? 'auth_ok' : 'auth_invalid', ha_version: 'mock' }));
        } else if (!ok) socket.send(JSON.stringify({ type: 'auth_invalid' }));
        else if (m.type === 'subscribe_events' && m.id !== undefined) {
          conn.subscribed.push(m.id);
          sockets.add(conn);
          socket.send(JSON.stringify({ id: m.id, type: 'result', success: true, result: null }));
        } else if (m.type === 'ping') socket.send(JSON.stringify({ id: m.id, type: 'pong' }));
      },
      close() {
        sockets.delete(conn);
      },
    };
  }

  /** `fetch` that talks to this hub in memory, for the browser and for tests. */
  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
    const headers = Object.fromEntries(
      Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const r = rest(init?.method ?? 'GET', url.pathname, headers, body);
    return new Response('text' in r && r.text ? String(r.body) : JSON.stringify(r.body), { status: r.status });
  }) as typeof fetch;

  /** A `WebSocket` class wired to this hub. Same shape as the standard one, as far as the adapter uses it. */
  class HubWebSocket {
    static readonly OPEN = 1;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private conn?: ReturnType<typeof attach>;
    constructor(_url: string) {
      // Like a real socket, nothing arrives until the caller has had a chance to set its handlers.
      queueMicrotask(() => {
        if (this.readyState === 3) return;
        this.readyState = 1;
        this.conn = attach({ send: (d) => this.onmessage?.({ data: d }) });
        this.onopen?.();
      });
    }
    send(data: string) {
      this.conn?.receive(data);
    }
    close() {
      this.readyState = 3;
      this.conn?.close();
      this.onclose?.();
    }
  }

  return {
    token,
    calls,
    rest,
    attach,
    fetch: mockFetch,
    WebSocket: HubWebSocket as unknown as typeof WebSocket,
    reset: () => ((calls.length = 0), reset()),
    /** What happens in a real home without Receipts: someone flips a switch, a routine runs, a cloud pokes a device. */
    simulate(entity_id: string, state: string, kind: ExternalKind) {
      change(
        entity_id,
        state,
        kind === 'manual'
          ? ctx({ user_id: 'user-guest' })
          : kind === 'automation'
            ? ctx({ parent_id: 'automation-evening' })
            : ctx(),
      );
    },
  };
}
export type MockHub = ReturnType<typeof createMockHub>;
