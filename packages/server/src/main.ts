import cors from 'cors';
import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { createEngine, jsonlStorage, runChaos } from '@receipts/core';
import { configFromEnv } from './ai/groq.ts';
import { aiRouter } from './ai/routes.ts';
import { registerAll } from './register.ts';

// Keys live in a git-ignored .env next to the server or at the repo root, never in the browser bundle.
for (const f of ['.env', '../../.env']) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* no file is fine */
  }
}

const engine = await createEngine(jsonlStorage(process.env.RECEIPTS_FILE ?? 'data/ledger.jsonl'), {
  secret: process.env.CONFIRM_SECRET || undefined,
});
console.log('ledger', await engine.ledger.verify());

// A fresh McpServer per request keeps the transport stateless; all state lives in `engine`.
const handler = createMcpHandler(() => registerAll(new McpServer({ name: 'receipts', version: '1.0.0' }), engine));
const app = createMcpExpressApp();
// Browser hosts (SimShow, basic-host) call from another local port; only loopback origins get CORS headers.
app.use(cors({ origin: /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, exposedHeaders: ['mcp-session-id'] }));
const node = toNodeHandler(handler);
app.all('/mcp', (req, res) => void node(req, res, req.body));
app.use(aiRouter(configFromEnv(), engine, { demo: !!process.env.DEMO }));
if (process.env.DEMO)
  app.post('/admin/chaos/:name', async (req, res) => {
    try {
      await runChaos(engine, req.params.name);
      res.sendStatus(204);
    } catch (e) {
      res.status(400).send(String(e instanceof Error ? e.message : e));
    }
  });
const port = Number(process.env.PORT ?? 3001);
app.listen(port, '127.0.0.1', () => console.log(`receipts MCP on http://127.0.0.1:${port}/mcp`));
