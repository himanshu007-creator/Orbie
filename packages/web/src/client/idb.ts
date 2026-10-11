import type { Receipt, Storage } from '@receipts/core';

// IndexedDB is the database for the hosted, frontend-only demo: receipts, the saved home and game progress all
// survive reloads with no server. If the browser blocks it (some private windows), everything keeps working in memory.

const DB = 'receipts';
const KV = 'kv';
const LEDGER = 'ledger';

const wrap = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(KV);
      req.result.createObjectStore(LEDGER, { autoIncrement: true });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });

let db: Promise<IDBDatabase | undefined> | undefined;
const handle = () => (db ??= open().catch(() => undefined));

const cache = new Map<string, unknown>();
let hydrated: Promise<void> | undefined;

/** Reads every saved value once, so the rest of the app can read synchronously. Call it before anything else. */
export const ready = () =>
  (hydrated ??= (async () => {
    const d = await handle();
    if (!d) return;
    const store = d.transaction(KV).objectStore(KV);
    const [keys, values] = await Promise.all([wrap(store.getAllKeys()), wrap(store.getAll())]);
    keys.forEach((k, i) => cache.set(String(k), values[i]));
  })().catch(() => undefined));

export const kv = {
  get: <T>(key: string): T | undefined => cache.get(key) as T | undefined,
  set(key: string, value: unknown) {
    cache.set(key, value);
    void handle().then(
      (d) => d && wrap(d.transaction(KV, 'readwrite').objectStore(KV).put(value, key)).catch(() => {}),
    );
  },
};

export const idbStorage = (): Storage => ({
  async load() {
    const d = await handle();
    return d ? ((await wrap(d.transaction(LEDGER).objectStore(LEDGER).getAll())) as Receipt[]) : [];
  },
  async append(r) {
    const d = await handle();
    if (d) await wrap(d.transaction(LEDGER, 'readwrite').objectStore(LEDGER).add(r));
  },
});

/** Forgets everything this demo saved in the browser. */
export async function wipe() {
  cache.clear();
  const d = await handle();
  if (!d) return;
  await Promise.all([KV, LEDGER].map((s) => wrap(d.transaction(s, 'readwrite').objectStore(s).clear())));
}
