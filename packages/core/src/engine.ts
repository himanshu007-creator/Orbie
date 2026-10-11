import { Clock } from './clock.ts';
import { copy, type Tone } from './copy.ts';
import { scanGhosts } from './ghosts.ts';
import { Home, type HomeLike, type Observed } from './home.ts';
import { Ledger, type Draft } from './ledger.ts';
import { evaluate, verdictOf, type Draft2 } from './policy.ts';
import { resolve } from './resolver.ts';
import type { Action, Device, Excluded, Hit, Power, Receipt, Verdict } from './schemas.ts';
import { memoryStorage, type Storage } from './storage.ts';
import { why } from './why.ts';

const AGENT = 'assistant';
const PLAN_TTL = 5 * 60_000;

type Ctx = { utterance?: string; room?: string };
type StoredPlan = {
  id: string;
  changes: Draft2;
  excluded: Excluded[];
  ctx: Ctx;
  verdict: Verdict;
  hits: Hit[];
  expires: number;
  used: boolean;
};

const b64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
async function hmac(secret: string, msg: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
}

const powerFor = (d: Device, a: Action): Power =>
  d.kind === 'lock'
    ? a === 'unlock' || a === 'on'
      ? 'unlocked'
      : 'locked'
    : a === 'on' || a === 'unlock'
      ? 'on'
      : 'off';
const observed = (c: Observed): Draft => ({
  kind: 'observed',
  actor: c.source.actor,
  ref: c.source.ref,
  changes: [{ id: c.id, from: c.from, to: c.to }],
  excluded: [],
  evidence: c.source.actor === 'unknown' ? '?' : 'B',
});

export class Engine {
  private plans = new Map<string, StoredPlan>();
  readonly say;
  constructor(
    public home: HomeLike,
    readonly ledger: Ledger,
    readonly clock: Clock,
    private secret: string,
    tone: Tone,
  ) {
    this.say = copy(tone);
    this.watch();
  }

  private unwatch: () => void = () => {};
  private watch() {
    this.unwatch();
    this.unwatch = this.home.subscribe((c) => {
      if (c.source.actor !== 'voice_agent') void this.ledger.append(observed(c));
    });
  }

  /** Swaps in a different home. Pending plans are dropped; the ledger stays, so old receipts still verify. */
  setHome(home: HomeLike) {
    this.home = home;
    this.plans.clear();
    this.watch();
  }

  nameOf = (id: string) => this.home.devices.find((d) => d.id === id)?.name ?? id;
  private now = () => this.clock.now().getTime();
  private fact = (r: Receipt) => this.say.fact(r, this.nameOf);

  find(query?: string) {
    const q =
      query
        ?.toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.replace(/s$/, '')) ?? [];
    return this.home.devices
      .filter(
        (d) =>
          !q.length ||
          q.some((w) => [d.id, d.name, d.room, d.kind, ...(d.aliases ?? [])].join(' ').toLowerCase().includes(w)),
      )
      .map((d) => ({ ...d, state: this.home.state.get(d.id)! }));
  }

  async plan(cmd: { action: Action; target_text: string }, ctx: Ctx) {
    const { targets, excluded } = resolve(this.home.devices, cmd.target_text, ctx.room);
    const changes = targets.map((device) => ({ device, to: powerFor(device, cmd.action) }));
    await this.ledger.idle();
    const hits = changes.length
      ? evaluate(changes, this.ledger.items, this.now())
      : [{ id: 'no_match', verdict: 'block' as const, why: 'Nothing matched that request' }];
    const verdict = verdictOf(hits);
    const id = crypto.randomUUID();
    const expires = this.now() + PLAN_TTL;
    this.plans.set(id, { id, changes, excluded, ctx, verdict, hits, expires, used: false });
    return {
      plan_id: id,
      verdict,
      targets: changes,
      excluded,
      hits,
      confirm_token: verdict === 'confirm' ? await hmac(this.secret, `${id}.${expires}`) : undefined,
    };
  }

  async act(planId: string, token?: string): Promise<{ receipt: Receipt; collapsed: boolean }> {
    const p = this.plans.get(planId);
    if (!p || p.used) throw new Error('Unknown or already used plan; call home_plan again');
    if (p.expires < this.now()) throw new Error('Plan expired; call home_plan again');
    if (p.verdict === 'confirm' && token !== (await hmac(this.secret, `${p.id}.${p.expires}`)))
      throw new Error('Confirmation required: pass the confirm_token from home_plan after the user agrees');
    p.used = true;
    const base = {
      actor: 'voice_agent' as const,
      ref: AGENT,
      utterance: p.ctx.utterance,
      room: p.ctx.room,
      excluded: p.excluded,
    };
    if (p.verdict === 'block')
      return {
        collapsed: false,
        receipt: await this.ledger.append({
          ...base,
          kind: 'refusal',
          changes: [],
          evidence: 'A',
          ref: p.hits.map((h) => h.why).join('; '),
        }),
      };
    if (p.verdict === 'collapse')
      return { collapsed: true, receipt: this.ledger.items.findLast((r) => r.kind === 'action' && !r.dry)! };
    // In preview mode (a real home with nothing armed) the plan runs and is recorded, but no device is touched. The
    // receipt says so: it carries the intended change, evidence C, and the dry flag.
    const dry = this.home.dry === true;
    const changes = [];
    for (const c of p.changes) {
      const from = this.home.state.get(c.device.id)!;
      const to = await this.home.set(c.device.id, c.to, { actor: 'voice_agent', ref: AGENT });
      changes.push({ id: c.device.id, from, to: dry ? c.to : to });
    }
    const receipt = await this.ledger.append({
      ...base,
      kind: 'action',
      changes,
      evidence: !dry && changes.every((c, i) => c.to === p.changes[i]!.to) ? 'A' : 'C',
      ...(dry ? { dry: true } : {}),
    });
    return { receipt, collapsed: false };
  }

  async undo(receiptId?: string) {
    await this.ledger.idle();
    const items = this.ledger.items;
    const undone = new Set(items.filter((r) => r.kind === 'undo').map((r) => r.linkedTo));
    const target = receiptId
      ? items.find((r) => r.id === receiptId)
      : items.findLast((r) => r.kind === 'action' && !r.dry && !undone.has(r.id));
    if (!target) return { conflicts: [] };
    if (target.kind !== 'action' || undone.has(target.id))
      throw new Error(`Receipt ${target.id} is not an action that can be undone`);
    const conflicts = target.changes
      .filter((c) => this.home.state.get(c.id) !== c.to)
      .map((c) => ({ id: c.id, expected: c.to, actual: this.home.state.get(c.id)! }));
    if (conflicts.length) return { target, conflicts };
    const changes = [];
    for (const c of target.changes) {
      changes.push({
        id: c.id,
        from: c.to,
        to: await this.home.set(c.id, c.from, { actor: 'voice_agent', ref: AGENT }),
      });
    }
    const receipt = await this.ledger.append({
      kind: 'undo',
      actor: 'voice_agent',
      ref: AGENT,
      changes,
      excluded: [],
      linkedTo: target.id,
      evidence: changes.every((c, i) => c.to === target.changes[i]!.from) ? 'A' : 'C',
    });
    return { target, receipt, conflicts };
  }

  async why(deviceText?: string, around?: string, windowMin?: number, claim?: Power) {
    await this.ledger.idle();
    const last = this.ledger.items.at(-1);
    const id = deviceText ? resolve(this.home.devices, deviceText).targets[0]?.id : last?.changes[0]?.id;
    if (!id)
      throw new Error(deviceText ? `No device matches "${deviceText}"; call home_find` : 'Nothing is recorded yet');
    const at = around ? Date.parse(around) : deviceText || !last ? this.now() : Date.parse(last.ts);
    return { id, ...why(this.ledger.items, id, at, this.fact, windowMin && windowMin * 60_000, claim) };
  }

  async timeline(windowMin: number, deviceId?: string) {
    await this.ledger.idle();
    const since = this.now() - windowMin * 60_000;
    const receipts = this.ledger.items.filter(
      (r) => Date.parse(r.ts) >= since && (!deviceId || r.changes.some((c) => c.id === deviceId)),
    );
    return { receipts: receipts.slice(-50), chain: await this.ledger.verify() };
  }

  async ghosts(windowMin: number) {
    await this.ledger.idle();
    return scanGhosts(this.ledger.items, this.now() - windowMin * 60_000);
  }

  reset() {
    this.plans.clear();
    this.home.reset();
  }
}

export async function createEngine(
  store: Storage = memoryStorage(),
  o: { clock?: Clock; secret?: string; tone?: Tone; home?: HomeLike } = {},
) {
  const clock = o.clock ?? new Clock();
  return new Engine(
    o.home ?? new Home(),
    await Ledger.open(store, clock),
    clock,
    o.secret ?? crypto.randomUUID(),
    o.tone ?? 'plain',
  );
}
