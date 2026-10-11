import { defineConfig } from '@playwright/test';

const API = 'http://127.0.0.1:3101';
const WEB = 'http://127.0.0.1:5199';

// A throwaway server (empty ledger, no AI key) serving the production build: one origin for the page, /mcp and /api.
// SwiftShader gives headless WebGL. Run `npm run build` first; `npm run e2e` does.
const URL = 'http://127.0.0.1:3101';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  use: {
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
      RECEIPTS_FILE: `${process.cwd()}/e2e/.data/ledger.jsonl`,
      HOME_FILE: `${process.cwd()}/e2e/.data/home.json`,
    },
    reuseExistingServer: false,
  },
});
