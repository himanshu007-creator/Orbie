import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server';
import { createEngine, jsonlStorage, runChaos } from '@receipts/core';
import { configFromEnv } from './ai/provider.ts';
import { aiRouter } from './ai/routes.ts';
import { createHa } from './ha.ts';
import { homeRouter, loadHome } from './homeStore.ts';
import { registerAll } from './register.ts';

// Keys live in a git-ignored .env next to the server or at the repo root, never in the browser bundle.
for (const f of ['.env', '../../.env']) {
  try {
    process.loadEnvFile(f);
  } catch {
    /* no file is fine */
  }
}

const homeFile = process.env.HOME_FILE ?? 'data/home.json';
const home = await loadHome(homeFile);
const ha = createHa(process.env);
const engine = await createEngine(jsonlStorage(process.env.RECEIPTS_FILE ?? 'data/ledger.jsonl'), {
  secret: process.env.CONFIRM_SECRET || undefined,
  home: await ha.build(home),
});
console.log('ledger', await engine.ledger.verify());

// A fresh McpServer per request keeps the transport stateless; all state lives in `engine`.
const handler = createMcpHandler(() => registerAll(new McpServer({ name: 'orbie', version: '1.0.0' }), engine));
// Bound to loopback by default. Inside a container set HOST=0.0.0.0 and ALLOWED_HOSTS to the names people will use;
// Host and Origin are then checked against that list instead of being open.
const host = process.env.HOST ?? '127.0.0.1';
const allowedHosts = process.env.ALLOWED_HOSTS?.split(',')
  .map((h) => h.trim())
  .filter(Boolean);
const app = createMcpExpressApp({ host, allowedHosts, allowedOrigins: allowedHosts });
// Browser hosts (SimShow, basic-host) call from another local port; only loopback origins get CORS headers.
app.use(cors({ origin: /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/, exposedHeaders: ['mcp-session-id'] }));
const node = toNodeHandler(handler);
app.all('/mcp', (req, res) => void node(req, res, req.body));
app.use(homeRouter(engine, { file: homeFile, initial: home, build: ha.build }));
app.use(ha.router());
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

// One origin and one port for the page, /mcp and /api/*: the built web app is served from here.
if (process.env.SERVE_WEB) {
  const dist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  app.use(express.static(dist));
  app.get(/^\/(?!mcp|api|admin).*/, (_req, res) => res.sendFile('index.html', { root: dist }));
}

app.listen(port, host, () => console.log(`receipts MCP on http://${host}:${port}/mcp`));
