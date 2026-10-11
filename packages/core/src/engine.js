import { Clock } from './clock.js';
import { copy } from './copy.js';
import { scanGhosts } from './ghosts.js';
import { Home } from './home.js';
import { Ledger } from './ledger.js';
import { evaluate, verdictOf } from './policy.js';
import { resolve } from './resolver.js';
import { memoryStorage } from './storage.js';
import { why } from './why.js';
const AGENT = 'assistant';
const PLAN_TTL = 5 * 60_000;
const b64url = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
}
const powerFor = (d, a) =>
  d.kind === 'lock'
    ? a === 'unlock' || a === 'on'
      ? 'unlocked'
      : 'locked'
    : a === 'on' || a === 'unlock'
      ? 'on'
      : 'off';
const observed = (c) => ({
  kind: 'observed',
  actor: c.source.actor,
  ref: c.source.ref,
  changes: [{ id: c.id, from: c.from, to: c.to }],
  excluded: [],
  evidence: c.source.actor === 'unknown' ? '?' : 'B',
});
export class Engine {
  home;
  ledger;
  clock;
  secret;
  plans = new Map();
  say;
  constructor(home, ledger, clock, secret, tone) {
    this.home = home;
    this.ledger = ledger;
    this.clock = clock;
    this.secret = secret;
    this.say = copy(tone);
    home.subscribe((c) => {
      if (c.source.actor !== 'voice_agent') void this.ledger.append(observed(c));
    });
  }
  nameOf = (id) => this.home.devices.find((d) => d.id === id)?.name ?? id;
  now = () => this.clock.now().getTime();
  fact = (r) => this.say.fact(r, this.nameOf);
  find(query) {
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
      .map((d) => ({ ...d, state: this.home.state.get(d.id) }));
  }
  async plan(cmd, ctx) {
    const { targets, excluded } = resolve(this.home.devices, cmd.target_text, ctx.room);
    const changes = targets.map((device) => ({ device, to: powerFor(device, cmd.action) }));
    await this.ledger.idle();
    const hits = changes.length
      ? evaluate(changes, this.ledger.items, this.now())
      : [{ id: 'no_match', verdict: 'block', why: 'Nothing matched that request' }];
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
  async act(planId, token) {
    const p = this.plans.get(planId);
    if (!p || p.used) throw new Error('Unknown or already used plan; call home_plan again');
    if (p.expires < this.now()) throw new Error('Plan expired; call home_plan again');
    if (p.verdict === 'confirm' && token !== (await hmac(this.secret, `${p.id}.${p.expires}`)))
      throw new Error('Confirmation required: pass the confirm_token from home_plan after the user agrees');
    p.used = true;
    const base = {
      actor: 'voice_agent',
      ref: AGENT,
      utterance: p.ctx.utterance,
      room: p.ctx.room,
      excluded: p.excluded,
    };
    if (p.verdict === 'block')
      return this.ledger.append({
        ...base,
        kind: 'refusal',
        changes: [],
        evidence: 'A',
        ref: p.hits.map((h) => h.why).join('; '),
      });
    if (p.verdict === 'collapse') return this.ledger.items.findLast((r) => r.kind === 'action');
    const changes = p.changes.map((c) => ({
      id: c.device.id,
      from: this.home.state.get(c.device.id),
      to: this.home.set(c.device.id, c.to, { actor: 'voice_agent', ref: AGENT }),
    }));
    return this.ledger.append({
      ...base,
      kind: 'action',
      changes,
      evidence: changes.every((c, i) => c.to === p.changes[i].to) ? 'A' : 'C',
    });
  }
  async undo(receiptId) {
    await this.ledger.idle();
    const items = this.ledger.items;
    const undone = new Set(items.filter((r) => r.kind === 'undo').map((r) => r.linkedTo));
    const target = receiptId
      ? items.find((r) => r.id === receiptId)
      : items.findLast((r) => r.kind === 'action' && !undone.has(r.id));
    if (!target) return { conflicts: [] };
    if (target.kind !== 'action' || undone.has(target.id))
      throw new Error(`Receipt ${target.id} is not an action that can be undone`);
    const conflicts = target.changes
      .filter((c) => this.home.state.get(c.id) !== c.to)
      .map((c) => ({ id: c.id, expected: c.to, actual: this.home.state.get(c.id) }));
    if (conflicts.length) return { target, conflicts };
    const changes = target.changes.map((c) => ({
      id: c.id,
      from: c.to,
      to: this.home.set(c.id, c.from, { actor: 'voice_agent', ref: AGENT }),
    }));
    const receipt = await this.ledger.append({
      kind: 'undo',
      actor: 'voice_agent',
      ref: AGENT,
      changes,
      excluded: [],
      linkedTo: target.id,
      evidence: changes.every((c, i) => c.to === target.changes[i].from) ? 'A' : 'C',
    });
    return { target, receipt, conflicts };
  }
  async why(deviceText, around, windowMin) {
    await this.ledger.idle();
    const last = this.ledger.items.at(-1);
    const id = deviceText ? resolve(this.home.devices, deviceText).targets[0]?.id : last?.changes[0]?.id;
    if (!id)
      throw new Error(deviceText ? `No device matches "${deviceText}"; call home_find` : 'Nothing is recorded yet');
    const at = around ? Date.parse(around) : deviceText || !last ? this.now() : Date.parse(last.ts);
    return { id, ...why(this.ledger.items, id, at, this.fact, windowMin && windowMin * 60_000) };
  }
  async timeline(windowMin, deviceId) {
    await this.ledger.idle();
    const since = this.now() - windowMin * 60_000;
    const receipts = this.ledger.items.filter(
      (r) => Date.parse(r.ts) >= since && (!deviceId || r.changes.some((c) => c.id === deviceId)),
    );
    return { receipts: receipts.slice(-50), chain: await this.ledger.verify() };
  }
  async ghosts(windowMin) {
    await this.ledger.idle();
    return scanGhosts(this.ledger.items, this.now() - windowMin * 60_000);
  }
  reset() {
    this.plans.clear();
    this.home.reset();
  }
}
export async function createEngine(store = memoryStorage(), o = {}) {
  const clock = o.clock ?? new Clock();
  return new Engine(
    o.home ?? new Home(),
    await Ledger.open(store, clock),
    clock,
    o.secret ?? crypto.randomUUID(),
    o.tone ?? 'plain',
  );
}
