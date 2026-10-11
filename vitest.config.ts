import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Tests read workspace sources directly, so `npm test` works on a fresh clone before any build.
export default defineConfig({
  resolve: {
    alias: {
      '@receipts/core': src('packages/core/src/index.ts'),
      '@receipts/bench': src('packages/bench/src/scenarios.ts'),
    },
  },
  test: { include: ['packages/*/src/**/*.test.{ts,tsx}'] },
});
