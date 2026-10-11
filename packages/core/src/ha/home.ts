import type { Observed, Source } from '../home.ts';
import type { Actor, Device, Power } from '../schemas.ts';
import { HaClient, domainOf, powerOf, serviceFor } from './client.ts';
import type { HaContext, MockHub } from './mock.ts';

const OWN_CONTEXT_MS = 10_000;
const BACKOFF = { start: 1000, max: 30_000 };

/**
 * Who did this? A context id we issued is our own action (it already has a receipt). A parent id means an automation
 * triggered it, a user id means a person or app did, and with neither it is unknown. One unknown change is not an
 * alarm: a physical switch, a vendor cloud and a voice integration can all look like this.
 */
export function classify(
  c: Pick<HaContext, 'parent_id' | 'user_id'> | undefined,
  issued: boolean,
): { actor: Actor; ref?: string } {
  if (issued) return { actor: 'voice_agent' };
  if (c?.parent_id) return { actor: 'automation', ref: `automation ${c.parent_id}` };
  if (c?.user_id) return { actor: 'manual', ref: 'Home Assistant user or app' };
  return { actor: 'unknown' };
}

interface HaEvent {
  type: string;
  id?: number;
  event?: {
    data: { entity_id: string; new_state: { state: string; context?: HaContext } | null };
    context?: HaContext;
  };
}

export interface HaHomeOptions {
  client: HaClient;
  devices: Device[];
  /** True only when real service calls are allowed. Anything else is preview mode. */
  live(): boolean;
  /** Present when the hub is the simulated one; it lets the Playground flip things the way a real person would. */
  mock?: MockHub;
  WebSocket?: typeof WebSocket;
  now?: () => number;
}

/** The same home interface as the simulated apartment, backed by a Home Assistant hub. */
export class HaHome {
  readonly devices: Device[];
  readonly state = new Map<string, Power>();
  private subs = new Set<(c: Observed) => void>();
  private issued = new Map<string, number>();
  /** Entities with a service call in flight: the echo can beat the HTTP response, so its context id is not known yet. */
  private calling = new Set<string>();
  private byEntity = new Map<string, Device>();
  private socket?: { close(): void };
  private stopped = false;
  private delay = BACKOFF.start;
  private now: () => number;

  constructor(private o: HaHomeOptions) {
    this.devices = o.devices;
    this.now = o.now ?? Date.now;
    for (const d of o.devices) if (d.source) this.byEntity.set(d.source.entity_id, d);
    for (const d of o.devices) this.state.set(d.id, d.initial ?? 'off');
  }

  get dry() {
    return !this.o.live();
  }

  /** Reads the real states, then listens for changes. Reconnects with backoff and re-reads after every reconnect. */
  async start() {
    await this.resync(false);
    await new Promise<void>((listening) => this.connect(listening));
  }
  stop() {
    this.stopped = true;
    this.socket?.close();
  }

  private emit(c: Observed) {
    this.subs.forEach((cb) => cb(c));
  }
  private own(id: string | undefined) {
    const until = id ? this.issued.get(id) : undefined;
    return until !== undefined && until > this.now();
  }

  private apply(entity_id: string, raw: string, ctx: HaContext | undefined, announce: boolean) {
    const device = this.byEntity.get(entity_id);
    const to = device && powerOf(domainOf(entity_id), raw);
    if (!device || !to) return;
    const from = this.state.get(device.id)!;
    if (from === to) return;
    this.state.set(device.id, to);
    if (announce)
      this.emit({ id: device.id, from, to, source: classify(ctx, this.calling.has(entity_id) || this.own(ctx?.id)) });
  }

  private async resync(announce: boolean) {
    for (const s of await this.o.client.states()) this.apply(s.entity_id, s.state, s.context, announce);
  }

  private connect(listening?: () => void) {
    if (this.stopped) return listening?.();
    const WS = this.o.WebSocket ?? globalThis.WebSocket;
    const ws = new WS(this.o.client.url.replace(/^http/, 'ws') + '/api/websocket');
    this.socket = ws;
    ws.onmessage = (e: { data: unknown }) => {
      const m = JSON.parse(String(e.data)) as HaEvent;
      if (m.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: this.o.client.token }));
      else if (m.type === 'auth_ok') {
        this.delay = BACKOFF.start;
        ws.send(JSON.stringify({ id: 1, type: 'subscribe_events', event_type: 'state_changed' }));
        void this.resync(true).catch(() => {});
      } else if (m.type === 'result') listening?.();
      else if (m.type === 'event' && m.event?.data.new_state) {
        const { entity_id, new_state } = m.event.data;
        this.apply(entity_id, new_state.state, m.event.context ?? new_state.context, true);
      }
    };
    ws.onclose = () => {
      listening?.();
      if (this.stopped) return;
      setTimeout(() => this.connect(), this.delay);
      this.delay = Math.min(this.delay * 2, BACKOFF.max);
    };
  }

  async set(id: string, to: Power, source: Source): Promise<Power> {
    const device = this.devices.find((d) => d.id === id);
    const entity = device?.source?.entity_id;
    if (!device || !entity) throw new Error(`${id} is not backed by a Home Assistant entity`);
    const before = this.state.get(id)!;
    // The agent's own action. In preview mode nothing real is touched and the state stays as it is.
    if (source.actor === 'voice_agent') {
      if (this.dry) return before;
      const domain = domainOf(entity);
      const service = serviceFor(domain, to);
      if (!service) throw new Error(`Home Assistant cannot ${to} a ${domain}`);
      this.calling.add(entity);
      const [changed] = await this.o.client
        .callService(domain, service, entity)
        .finally(() => this.calling.delete(entity));
      if (changed?.context.id) this.issued.set(changed.context.id, this.now() + OWN_CONTEXT_MS);
      const now = (changed && powerOf(domain, changed.state)) ?? to;
      this.state.set(id, now);
      return now;
    }
    // Anything else is the Playground imitating the outside world, which only the simulated hub can do.
    if (!this.o.mock) throw new Error('The Playground can only make changes on the simulated hub, never on a real one');
    this.o.mock.simulate(
      entity,
      hubState(device, to),
      source.actor === 'automation' ? 'automation' : source.actor === 'manual' ? 'manual' : 'unknown',
    );
    return this.state.get(id) ?? to;
  }

  reset() {
    this.o.mock?.reset();
  }

  subscribe(cb: (c: Observed) => void) {
    this.subs.add(cb);
    return () => void this.subs.delete(cb);
  }
}

const hubState = (d: Device, to: Power) => (d.kind === 'climate' ? (to === 'on' ? 'heat' : 'off') : to);
