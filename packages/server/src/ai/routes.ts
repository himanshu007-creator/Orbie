import express, { Router } from 'express';
import * as z from 'zod/v4';
import { phantom, type Engine } from '@receipts/core';
import { MAX_BODY, Plot, chat, status, transcribe, type Out } from './handlers.ts';
import type { AiConfig } from './provider.ts';

// A small per-IP bucket so a stray loop cannot burn the shared free-tier quota.
const bucket = (perMinute: number) => {
  const hits = new Map<string, number[]>();
  return (ip: string) => {
    const now = Date.now();
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
    recent.push(now);
    hits.set(ip, recent);
    return recent.length <= perMinute;
  };
};

export function aiRouter(cfg: AiConfig, engine: Engine, opts: { demo: boolean }) {
  const r = Router();
  const allow = bucket(60);
  const reply = (res: express.Response, o: Out) => void res.status(o.status).json(o.json);
  const limited = (req: express.Request, res: express.Response) => {
    if (allow(req.ip ?? 'local')) return false;
    res.status(429).json({ error: 'slow down' });
    return true;
  };

  r.get('/api/status', (_req, res) => reply(res, status(cfg)));

  r.post('/api/llm', express.json({ limit: MAX_BODY }), async (req, res) => {
    if (!limited(req, res)) reply(res, await chat(cfg, req.body));
  });

  r.post('/api/stt', express.raw({ type: 'audio/*', limit: '2mb' }), async (req, res) => {
    if (limited(req, res)) return;
    const audio = Buffer.isBuffer(req.body) ? req.body : new Uint8Array();
    reply(res, await transcribe(cfg, audio, req.headers['content-type'] ?? ''));
  });

  if (opts.demo)
    r.post('/admin/ghost', express.json({ limit: 1024 }), async (req, res) => {
      const plot = Plot.safeParse(req.body);
      if (!plot.success) return void res.status(400).json({ error: z.prettifyError(plot.error) });
      if (!engine.home.state.has(plot.data.id))
        return void res.status(400).json({ error: `Unknown device ${plot.data.id}` });
      phantom(engine.home, engine.clock, plot.data);
      await engine.ledger.idle();
      res.sendStatus(204);
    });
  return r;
}
