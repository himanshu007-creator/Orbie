import type { Clock } from './clock.ts';
import type { Receipt } from './schemas.ts';
import type { Storage } from './storage.ts';

const GENESIS = '0'.repeat(64);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
// Sorted keys make the hash independent of property order after a JSON round trip.
const canon = (o: unknown) =>
  JSON.stringify(o, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

export type Draft = Omit<Receipt, 'id' | 'ts' | 'prev' | 'hash'>;

export class Ledger {
  private tail: Promise<unknown> = Promise.resolve();
  private checked = { upTo: 0, hash: GENESIS };
  private constructor(
    private store: Storage,
    private clock: Clock,
    readonly items: Receipt[],
  ) {}
  static async open(store: Storage, clock: Clock) {
    return new Ledger(store, clock, await store.load());
  }

  append(draft: Draft): Promise<Receipt> {
    // Stamped before queueing: a burst of observed changes keeps its own times even though writes are serialized.
    const ts = this.clock.now().toISOString();
    const job = this.tail.then(async () => {
      const prev = this.items.at(-1)?.hash ?? GENESIS;
      const body = {
        ...draft,
        id: String(this.items.length + 1).padStart(4, '0'),
        ts,
        prev,
      };
      const receipt = { ...body, hash: await sha256(prev + canon(body)) };
      await this.store.append(receipt);
      this.items.push(receipt);
      return receipt;
    });
    this.tail = job.catch(() => {});
    return job;
  }

  idle = () => this.tail;

  // The verified prefix is cached so repeated calls only hash new receipts; reopen the ledger for a full re-check.
  async verify() {
    let { upTo, hash: prev } = this.checked;
    for (const { hash, ...body } of this.items.slice(upTo)) {
      if (body.prev !== prev || hash !== (await sha256(prev + canon(body)))) return { ok: false as const, at: body.id };
      prev = hash;
      upTo++;
    }
    this.checked = { upTo, hash: prev };
    return { ok: true as const, count: this.items.length };
  }
}
