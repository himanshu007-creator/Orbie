import { defineConfig } from '@playwright/test';

// A throwaway server (empty ledger, no AI key) serving the production build: one origin for the page, /mcp and /api.
// SwiftShader gives headless WebGL. Run `npm run build` first; `npm run e2e` does.
const URL = 'http://127.0.0.1:3101';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  // The 3D scene is drawn in software here (no GPU), so the defaults of five seconds are too tight.
  expect: { timeout: 12_000 },
  workers: 1,
  use: {
    actionTimeout: 20_000,
    baseURL: URL,
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'rm -rf e2e/.data && npm run start -w @receipts/server',
    url: `${URL}/api/status`,
    env: {
      PORT: '3101',
      SERVE_WEB: '1',
      DEMO: '1',
      GROQ_API_KEY: '',
      LLM_API_KEY: '',
      RECEIPTS_FILE: `${process.cwd()}/e2e/.data/ledger.jsonl`,
      HOME_FILE: `${process.cwd()}/e2e/.data/home.json`,
    },
    reuseExistingServer: false,
  },
});
