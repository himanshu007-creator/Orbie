import express from 'express';
import type { AddressInfo } from 'node:net';
import { createEngine } from '@receipts/core';
import { afterEach, describe, expect, it } from 'vitest';
import { GROQ_URL, configFromEnv, parseReset, type AiConfig } from './provider.ts';
import { aiRouter } from './routes.ts';

const closers: (() => void)[] = [];
afterEach(() => closers.splice(0).forEach((c) => c()));

const serve = async (cfg: Partial<AiConfig>) => {
  const sent: { url: string; body?: string; auth?: string }[] = [];
  const mock = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({
      url: String(url),
      body: typeof init?.body === 'string' ? init.body : undefined,
      auth: (init?.headers as Record<string, string>)?.authorization,
    });
    return new Response(JSON.stringify({ choices: [{ message: { content: 'hi' } }], text: 'lights off' }), {
      status: 200,
      headers: {
        'x-ratelimit-remaining-tokens': '4200',
        'x-ratelimit-limit-tokens': '8000',
        'x-ratelimit-reset-tokens': '1m2.5s',
      },
    });
  }) as typeof fetch;
  const engine = await createEngine();
  const app = express().use(
    aiRouter(
      {
        baseUrl: GROQ_URL,
        key: 'test-key',
        model: 'primary-model',
        fallbackModel: 'backup-model',
        stt: { baseUrl: GROQ_URL, key: 'test-key', model: 'stt-model' },
        fetch: mock,
        ...cfg,
      },
      engine,
      { demo: true },
    ),
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  closers.push(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, sent, engine };
};
const post = (url: string, body: unknown, init: RequestInit = {}) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...init });
const msg = { messages: [{ role: 'user', content: 'it is dark' }] };

it('parses every duration shape Groq uses', () => {
  expect([parseReset('690ms'), parseReset('7.66s'), parseReset('2m59.56s'), parseReset(null)]).toEqual([
    690,
    7660,
    179_560,
    undefined,
  ]);
});

describe('ai routes', () => {
  it('reports ai:false and answers 503 without a key', async () => {
    const { base } = await serve({ key: undefined });
    expect(await (await fetch(`${base}/api/status`)).json()).toEqual({ ai: false, stt: false });
    expect((await post(`${base}/api/llm`, msg)).status).toBe(503);
    expect((await post(`${base}/api/stt`, '', { headers: { 'content-type': 'audio/webm' } })).status).toBe(503);
  });

  it('reports ai:true with a key', async () => {
    const { base } = await serve({});
    expect(await (await fetch(`${base}/api/status`)).json()).toEqual({ ai: true, stt: true });
  });

  it('picks the model on the server and ignores one sent by the client', async () => {
    const { base, sent } = await serve({});
    const res = await post(`${base}/api/llm`, { ...msg, model: 'attacker-model' });
    expect(res.status).toBe(200);
    const upstream = JSON.parse(sent[0]!.body!);
    expect(upstream).toMatchObject({ model: 'primary-model', temperature: 0, max_completion_tokens: 500 });
    expect(sent[0]!.auth).toBe('Bearer test-key');
    expect(await res.json()).toMatchObject({ energy: { remainingTokens: 4200, limitTokens: 8000, resetMs: 62_500 } });
  });

  it('uses the fallback model only when the client asks for a retry', async () => {
    const { base, sent } = await serve({});
    await post(`${base}/api/llm`, { ...msg, retry: true });
    expect(JSON.parse(sent[0]!.body!).model).toBe('backup-model');
  });

  it('rejects oversized, malformed and over-long requests', async () => {
    const { base, sent } = await serve({});
    expect((await post(`${base}/api/llm`, { messages: [{ role: 'user', content: 'x'.repeat(20_000) }] })).status).toBe(
      413,
    );
    expect((await post(`${base}/api/llm`, { messages: [] })).status).toBe(400);
    expect((await post(`${base}/api/llm`, { messages: Array(13).fill({ role: 'user', content: 'a' }) })).status).toBe(
      400,
    );
    expect(sent).toHaveLength(0);
  });

  it('forwards audio to Whisper and returns only the text', async () => {
    const { base, sent } = await serve({});
    const res = await fetch(`${base}/api/stt`, {
      method: 'POST',
      headers: { 'content-type': 'audio/mp4' },
      body: new Uint8Array([1, 2, 3]),
    });
    expect(await res.json()).toEqual({ text: 'lights off' });
    expect(sent[0]!.url).toContain('/audio/transcriptions');
  });

  it('plots a ghost only for known devices', async () => {
    const { base, engine } = await serve({});
    expect(
      (await post(`${base}/admin/ghost`, { id: 'light.nope', periodMin: 60, count: 6, jitterMin: 1 })).status,
    ).toBe(400);
    expect(
      (await post(`${base}/admin/ghost`, { id: 'light.k_strip', periodMin: 45, count: 5, jitterMin: 1 })).status,
    ).toBe(204);
    expect((await engine.ghosts(1440))[0]).toMatchObject({ id: 'light.k_strip', count: 5 });
  });
});

describe('any OpenAI-compatible provider', () => {
  it('reads LLM_* from the environment, with the old GROQ_* names as a fallback', () => {
    expect(configFromEnv({ GROQ_API_KEY: 'g', GROQ_MODEL: 'm' })).toMatchObject({
      baseUrl: GROQ_URL,
      key: 'g',
      model: 'm',
    });
    const c = configFromEnv({ LLM_BASE_URL: 'https://api.openai.com/v1/', LLM_API_KEY: 'k', LLM_MODEL: 'gpt-4o-mini' });
    expect(c).toMatchObject({
      baseUrl: 'https://api.openai.com/v1',
      fallbackModel: 'gpt-4o-mini',
      stt: { model: 'whisper-1', key: 'k' },
    });
    expect(configFromEnv({ LLM_BASE_URL: 'http://localhost:11434/v1', LLM_MODEL: 'llama3.2' }).stt.model).toBe('');
  });

  it('sends chat to the configured endpoint', async () => {
    const { base, sent } = await serve({ baseUrl: 'https://openrouter.example/v1' });
    await post(`${base}/api/llm`, msg);
    expect(sent[0]!.url).toBe('https://openrouter.example/v1/chat/completions');
  });

  it('works with a local model that needs no key', async () => {
    const { base, sent } = await serve({ baseUrl: 'http://localhost:11434/v1', key: undefined });
    expect(await (await fetch(`${base}/api/status`)).json()).toMatchObject({ ai: true });
    expect((await post(`${base}/api/llm`, msg)).status).toBe(200);
    expect(sent[0]!.auth).toBeUndefined();
  });

  it('is off with no key on the default endpoint, and voice is off without an STT model', async () => {
    expect(await (await fetch(`${(await serve({ key: undefined })).base}/api/status`)).json()).toMatchObject({
      ai: false,
    });
    const { base } = await serve({ stt: { baseUrl: GROQ_URL, model: '' } });
    expect(await (await fetch(`${base}/api/status`)).json()).toEqual({ ai: true, stt: false });
    expect(
      (
        await fetch(`${base}/api/stt`, {
          method: 'POST',
          headers: { 'content-type': 'audio/webm' },
          body: new Uint8Array([1]),
        })
      ).status,
    ).toBe(503);
  });
});
