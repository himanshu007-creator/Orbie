import type { Kind, Power, Style } from '../schemas.ts';
import type { HaState } from './mock.ts';

/** Typed by hand before a real home can be controlled; the server checks the same phrase. */
export const LIVE_PHRASE = 'I understand this controls my real devices';

export class HaError extends Error {
  constructor(
    readonly code: 'unauthorized' | 'unreachable' | 'bad_request',
    message: string,
  ) {
    super(message);
  }
}

export const KIND_OF: Record<string, Kind> = { light: 'light', switch: 'plug', lock: 'lock', climate: 'climate' };
export const domainOf = (entity_id: string) => entity_id.split('.')[0]!;

/** Home Assistant says "heat" or "cool" for a running thermostat, "on" for a switch: everything else is just on or off. */
export function powerOf(domain: string, state: string): Power | undefined {
  if (domain === 'lock')
    return state === 'locked' ? 'locked' : state === 'unlocked' || state === 'open' ? 'unlocked' : undefined;
  if (state === 'unavailable' || state === 'unknown') return undefined;
  if (domain === 'climate') return state === 'off' ? 'off' : 'on';
  return state === 'on' ? 'on' : state === 'off' ? 'off' : undefined;
}

const SERVICE: Record<string, Partial<Record<Power, string>>> = {
  light: { on: 'turn_on', off: 'turn_off' },
  switch: { on: 'turn_on', off: 'turn_off' },
  lock: { locked: 'lock', unlocked: 'unlock' },
  climate: { on: 'turn_on', off: 'turn_off' },
};
export const serviceFor = (domain: string, to: Power) => SERVICE[domain]?.[to];

export interface HaClientOptions {
  url: string;
  token: string;
  fetch?: typeof fetch;
}

/** The slice of Home Assistant's REST API that Receipts uses. The token lives here and goes nowhere else. */
export class HaClient {
  private base: string;
  constructor(private o: HaClientOptions) {
    this.base = o.url.replace(/\/+$/, '');
  }
  get url() {
    return this.base;
  }
  get token() {
    return this.o.token;
  }
  get fetch() {
    return this.o.fetch;
  }

  private async call(path: string, init: RequestInit = {}) {
    let res: Response;
    try {
      res = await (this.o.fetch ?? fetch)(this.base + path, {
        ...init,
        headers: { authorization: `Bearer ${this.o.token}`, 'content-type': 'application/json', ...init.headers },
      });
    } catch {
      throw new HaError('unreachable', `Could not reach ${this.base}. Is Home Assistant running at that address?`);
    }
    if (res.status === 401)
      throw new HaError(
        'unauthorized',
        'That token was not accepted. Create a new long-lived access token in your profile.',
      );
    if (!res.ok) throw new HaError('bad_request', `Home Assistant answered ${res.status}`);
    return res;
  }

  async ping() {
    await this.call('/api/');
  }
  async states(): Promise<HaState[]> {
    return (await this.call('/api/states')).json() as Promise<HaState[]>;
  }
  async callService(domain: string, service: string, entity_id: string): Promise<HaState[]> {
    return (
      await this.call(`/api/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify({ entity_id }) })
    ).json() as Promise<HaState[]>;
  }
  /** Area names come from one template render; an older or locked-down instance just returns no areas. */
  async areas(): Promise<Record<string, string>> {
    try {
      const template = '{% for s in states %}{{ s.entity_id }}|{{ area_name(s.entity_id) or "" }}\n{% endfor %}';
      const text = await (
        await this.call('/api/template', { method: 'POST', body: JSON.stringify({ template }) })
      ).text();
      return Object.fromEntries(
        text
          .split('\n')
          .filter(Boolean)
          .map((l) => l.split('|') as [string, string])
          .filter(([, area]) => area),
      );
    } catch {
      return {};
    }
  }
}

export interface Candidate {
  entity_id: string;
  name: string;
  kind: Kind;
  style: Style;
  area: string;
  /** Lights and switches start selected; locks and climate do not, so nothing sensitive is imported by accident. */
  selected: boolean;
}

const GUESS: [RegExp, Style][] = [
  [/freez|fridge/i, 'freezer'],
  [/grow/i, 'grow'],
  [/coffee|kettle/i, 'coffee'],
  [/\btv\b|television/i, 'tv'],
  [/heat/i, 'heater'],
  [/strip|led/i, 'strip'],
  [/sconce|wall/i, 'sconce'],
  [/bedside|table|desk/i, 'table'],
  [/lamp/i, 'lamp'],
  [/ceiling|pendant|overhead/i, 'pendant'],
];
const DEFAULT_STYLE: Record<Kind, Style> = { light: 'pendant', plug: 'plug', lock: 'lock', climate: 'dial' };
export const guessStyle = (name: string, kind: Kind): Style =>
  kind === 'lock' || kind === 'climate'
    ? DEFAULT_STYLE[kind]
    : (GUESS.find(([re]) => re.test(name))?.[1] ?? DEFAULT_STYLE[kind]);

/** Everything Receipts can control on this hub, with areas as room names ("Home" when an entity has none). */
export async function listCandidates(client: HaClient): Promise<Candidate[]> {
  const [states, areas] = await Promise.all([client.states(), client.areas()]);
  return states
    .filter((s) => KIND_OF[domainOf(s.entity_id)])
    .map((s) => {
      const kind = KIND_OF[domainOf(s.entity_id)]!;
      const name = s.attributes.friendly_name ?? s.entity_id;
      return {
        entity_id: s.entity_id,
        name,
        kind,
        style: guessStyle(name, kind),
        area: areas[s.entity_id] ?? 'Home',
        selected: kind === 'light' || kind === 'plug',
      };
    });
}
