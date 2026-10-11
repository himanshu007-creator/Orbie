import type { Device, Power, Receipt } from './schemas.ts';

export type Source = { actor: Receipt['actor']; ref?: string };
export type Observed = { id: string; from: Power; to: Power; source: Source };

export const DEVICES: Device[] = [
  {
    id: 'light.lr_ceiling',
    name: 'Living room ceiling light',
    aliases: ['living ceiling'],
    kind: 'light',
    room: 'living',
    initial: 'on',
  },
  { id: 'light.lr_lamp', name: 'Living room lamp', kind: 'light', room: 'living', initial: 'on' },
  { id: 'plug.lr_tv', name: 'TV', aliases: ['television'], kind: 'plug', room: 'living' },
  { id: 'plug.lr_heater', name: 'Space heater', aliases: ['heater'], kind: 'plug', room: 'living' },
  {
    id: 'light.br_ceiling',
    name: 'Bedroom ceiling light',
    aliases: ['bedroom ceiling'],
    kind: 'light',
    room: 'bedroom',
    initial: 'on',
  },
  { id: 'light.br_bedside', name: 'Bedside lamp', aliases: ['bedside'], kind: 'light', room: 'bedroom', initial: 'on' },
  {
    id: 'light.hall_lamp',
    name: 'Hallway lamp',
    aliases: ['hall lamp'],
    kind: 'light',
    room: 'hallway',
    initial: 'on',
  },
  {
    id: 'light.k_strip',
    name: 'Kitchen light strip',
    aliases: ['kitchen strip'],
    kind: 'light',
    room: 'kitchen',
    initial: 'on',
  },
  {
    id: 'plug.k_coffee',
    name: 'Coffee maker',
    aliases: ['coffee', 'coffee machine'],
    kind: 'plug',
    room: 'kitchen',
    caps: ['brew'],
  },
  {
    id: 'light.bs_main',
    name: 'Basement light',
    aliases: ['basement main'],
    kind: 'light',
    room: 'basement',
    initial: 'on',
  },
  {
    id: 'plug.bs_grow',
    name: 'Grow lights',
    aliases: ['grow plug'],
    kind: 'plug',
    room: 'basement',
    protected: true,
    initial: 'on',
  },
  { id: 'plug.bs_freezer', name: 'Freezer', kind: 'plug', room: 'basement', protected: true, initial: 'on' },
  {
    id: 'lock.front',
    name: 'Front door lock',
    aliases: ['front door', 'door'],
    kind: 'lock',
    room: 'hallway',
    initial: 'locked',
  },
  {
    id: 'climate.hall',
    name: 'Hallway thermostat',
    aliases: ['thermostat'],
    kind: 'climate',
    room: 'hallway',
    initial: 'on',
  },
];

export class Home {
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
    return () => this.subs.delete(cb);
  }
}
