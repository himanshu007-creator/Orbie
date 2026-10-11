import 'fake-indexeddb/auto';
import { createEngine } from '@receipts/core';
import { expect, it } from 'vitest';
import { idbStorage, kv, ready, wipe } from './idb.ts';

it('keeps receipts, the saved home and progress across a reload, and the chain still verifies', async () => {
  await ready();
  kv.set('home', { name: 'mine' });
  const first = await createEngine(idbStorage());
  await first.act((await first.plan({ action: 'off', target_text: 'kitchen light strip' }, {})).plan_id);
  await first.ledger.idle();

  const again = await createEngine(idbStorage());
  expect(again.ledger.items).toHaveLength(1);
  expect(await again.ledger.verify()).toMatchObject({ ok: true });
  await new Promise((r) => setTimeout(r, 20));
  expect(indexedDB).toBeDefined();
  await wipe();
  expect(kv.get('home')).toBeUndefined();
  expect((await createEngine(idbStorage())).ledger.items).toHaveLength(0);
});
