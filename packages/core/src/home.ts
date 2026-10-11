import type { Device, DeviceConfig, HomeDraft, Power, Receipt } from './schemas.ts';
import { DEMO_CONFIG } from './templates.ts';

export type Source = { actor: Receipt['actor']; ref?: string };
export type Observed = { id: string; from: Power; to: Power; source: Source };

/** What the engine needs from a home: the simulated one, or a real one behind an adapter. */
export interface HomeLike {
  readonly devices: Device[];
  readonly state: Map<string, Power>;
  /** True in preview mode: the engine plans and records, but nothing real is touched. */
  readonly dry?: boolean;
  /** A real home answers after its hub does, so this may be async; the result is the state actually observed. */
  set(id: string, to: Power, source: Source): Power | Promise<Power>;
  reset(): void;
  subscribe(cb: (c: Observed) => void): () => void;
}

export const devicesFromConfig = (c: HomeDraft): Device[] =>
  c.devices.map((d) => {
    const device: Partial<DeviceConfig> = { ...d };
    delete device.at; // placement belongs to the layout, not to the home
    return device as Device;
  });
export const homeFromConfig = (c: HomeDraft) => new Home(devicesFromConfig(c));

/** The demo apartment's devices, kept as a convenient constant for tests, the bench and the default home. */
export const DEVICES = devicesFromConfig(DEMO_CONFIG);

export class Home implements HomeLike {
  readonly state = new Map<string, Power>();
  private subs = new Set<(c: Observed) => void>();
  constructor(readonly devices: Device[] = DEVICES) {
    devices.forEach((d) => this.state.set(d.id, d.initial ?? 'off'));
  }

  set(id: string, to: Power, source: Source): Power {
    const from = this.state.get(id)!;
    this.state.set(id, to);
    this.subs.forEach((cb) => cb({ id, from, to, source }));
    return to;
  }

  // Silent on purpose: a demo reset is not a change anyone should be asked "why" about.
  reset() {
    this.devices.forEach((d) => this.state.set(d.id, d.initial ?? 'off'));
  }

  subscribe(cb: (c: Observed) => void) {
    this.subs.add(cb);
    return () => void this.subs.delete(cb);
  }
}
