import express, { Router } from 'express';
import * as z from 'zod/v4';
import { DEVICES, phantom, type Engine } from '@receipts/core';
import { energyOf, groq, modelOptions, type AiConfig } from './groq.ts';

const MAX_BODY = 16 * 1024;
const VOCAB =
  'lights, grow lights, freezer, hallway lamp, bedroom, bedside lamp, coffee maker, thermostat, front door, undo';
const EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
};

const Message = z.object({
  role: z.enum(['system', 'user', 'assistant', 'tool']),
  content: z.string().nullable().optional(),
  tool_calls: z.array(z.unknown()).optional(),
  tool_call_id: z.string().optional(),
});
const Tool = z.object({
  type: z.literal('function'),
  function: z.object({
    name: z.string(),
    description: z.string().optional(),
    parameters: z.record(z.string(), z.unknown()).optional(),
  }),
});
// The body has no model field on purpose: a client can ask for a retry, never for a particular model.
const LlmBody = z.object({
  messages: z.array(Message).min(1).max(12),
  tools: z.array(Tool).max(8).optional(),
  json: z.boolean().optional(),
  retry: z.boolean().optional(),
});
const Plot = z.object({
  id: z.enum(DEVICES.map((d) => d.id) as [string, ...string[]]),
  periodMin: z.number().int().min(30).max(120),
  count: z.number().int().min(4).max(10),
  jitterMin: z.number().min(0).max(5),
});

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
  const needKey: express.RequestHandler = (_req, res, next) =>
    cfg.key ? next() : void res.status(503).json({ error: 'AI is off: set GROQ_API_KEY on the server' });

  r.get('/api/status', (_req, res) => void res.json({ ai: !!cfg.key }));

  r.post('/api/llm', express.json({ limit: MAX_BODY }), needKey, async (req, res) => {
    if (!allow(req.ip ?? 'local')) return void res.status(429).json({ error: 'slow down' });
    // An earlier JSON parser may already have consumed the body, so the limit is checked on the parsed value too.
    if (JSON.stringify(req.body ?? {}).length > MAX_BODY)
      return void res.status(413).json({ error: 'Request too large' });
    const body = LlmBody.safeParse(req.body);
    if (!body.success) return void res.status(400).json({ error: z.prettifyError(body.error) });
    const { messages, tools, json, retry } = body.data;
    const model = retry ? cfg.fallbackModel : cfg.model;
    const upstream = await groq(cfg, '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        ...modelOptions(model),
        messages,
        ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
        ...(json ? { response_format: { type: 'json_object' } } : {}),
        temperature: 0,
        max_completion_tokens: 500,
      }),
    }).catch(() => undefined);
    if (!upstream) return void res.status(502).json({ error: 'Could not reach Groq' });
    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    res.status(upstream.status).json({ ...data, energy: energyOf(upstream.headers) });
  });

  r.post('/api/stt', express.raw({ type: 'audio/*', limit: '2mb' }), needKey, async (req, res) => {
    if (!allow(req.ip ?? 'local')) return void res.status(429).json({ error: 'slow down' });
    const type = (req.headers['content-type'] ?? '').split(';')[0]!;
    if (!Buffer.isBuffer(req.body) || !req.body.length)
      return void res.status(400).json({ error: 'Send recorded audio as the request body' });
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(req.body)], { type }), `speech.${EXT[type] ?? 'webm'}`);
    form.set('model', 'whisper-large-v3-turbo');
    form.set('language', 'en');
    form.set('prompt', VOCAB);
    form.set('response_format', 'json');
    const upstream = await groq(cfg, '/audio/transcriptions', { method: 'POST', body: form }).catch(() => undefined);
    if (!upstream) return void res.status(502).json({ error: 'Could not reach Groq' });
    const data = (await upstream.json().catch(() => ({}))) as { text?: string };
    res.status(upstream.status).json(upstream.ok ? { text: data.text ?? '' } : data);
  });

  if (opts.demo)
    r.post('/admin/ghost', express.json({ limit: 1024 }), async (req, res) => {
      const plot = Plot.safeParse(req.body);
      if (!plot.success) return void res.status(400).json({ error: z.prettifyError(plot.error) });
      phantom(engine.home, engine.clock, plot.data);
      await engine.ledger.idle();
      res.sendStatus(204);
    });
  return r;
}
