import { describe, expect, it } from 'vitest';
import { altText, decode, encode, receiptSvg, redact } from './share.ts';
import { DEVICES, type Receipt } from '@receipts/core';
import { registerDevices } from './format.ts';

const receipt: Receipt = {
  id: '0001',
  ts: '2026-10-12T02:14:09.000Z',
  kind: 'action',
  actor: 'voice_agent',
  utterance: 'lights off in the kitchen at 12 Elm Street',
  room: 'bedroom',
  changes: [{ id: 'light.hall_lamp', from: 'on', to: 'off' }],
  excluded: [{ id: 'plug.bs_grow', reason: 'protected' }],
  evidence: 'A',
  prev: '0',
  hash: 'f'.repeat(64),
};

registerDevices(DEVICES);

describe('share', () => {
  it('redacts to hour, kind, evidence and verdict only', () => {
    const red = redact(receipt);
    expect(red).toEqual({
      hour: '2026-10-12T02:00Z',
      stamp: 'VERIFIED',
      evidence: 'A',
      devices: [{ kind: 'light', to: 'off' }],
      fenced: 1,
    });
    expect(JSON.stringify(red)).not.toMatch(/Elm|hall|bedroom|grow/i);
  });

  it('round-trips through the URL fragment encoding', async () => {
    const red = redact(receipt);
    expect(await decode(await encode(red))).toEqual(red);
  });

  it('rejects a tampered link instead of rendering it', async () => {
    const evil = await encode({ ...redact(receipt), stamp: '"><script>alert(1)</script>' } as never);
    await expect(decode(evil)).rejects.toThrow();
  });

  it('renders svg and alt text from the same fields', () => {
    const red = redact(receipt);
    expect(receiptSvg(red, 1200, 630)).toContain('VERIFIED');
    expect(altText(red)).toContain('1 protected device fenced');
  });
});
