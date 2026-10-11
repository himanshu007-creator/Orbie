// Renders the share card (the redacted receipt SVG, 1200x630) to public/og.png. Run: npm run og -w @receipts/web
import { chromium } from '@playwright/test';
import { redact, receiptSvg } from '../src/ui/share.ts';

const sample = redact({
  id: '0001',
  ts: '2026-10-12T02:14:09.000Z',
  kind: 'action',
  actor: 'voice_agent',
  changes: [
    { id: 'light.br_ceiling', from: 'on', to: 'off' },
    { id: 'light.br_bedside', from: 'on', to: 'off' },
  ],
  excluded: [{ id: 'plug.bs_grow', reason: 'protected' }],
  evidence: 'A',
  prev: '0'.repeat(64),
  hash: 'a'.repeat(64),
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<body style="margin:0">${receiptSvg(sample, 1200, 630)}</body>`);
await page.screenshot({ path: new URL('../public/og.png', import.meta.url).pathname });
await browser.close();
