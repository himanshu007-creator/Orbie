import * as z from 'zod/v4';
import { GROQ_URL, energyOf, llm, modelOptions, stt, type AiConfig } from './provider.ts';

// Framework-free handlers: Express (routes.ts) and the Vercel functions (api/*.ts) both call these, so the hosted
// demo and the local server behave identically.

export const MAX_BODY = 16 * 1024;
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
export const Plot = z.object({
  id: z.string(),
  periodMin: z.number().int().min(30).max(120),
  count: z.number().int().min(4).max(10),
  jitterMin: z.number().min(0).max(5),
});

export interface Out {
  status: number;
  json: unknown;
}

// A local model (Ollama, LM Studio) needs no key, so "on" means a key or a non-default endpoint was configured.
export const aiOn = (cfg: AiConfig) => !!cfg.key || cfg.baseUrl !== GROQ_URL;
export const status = (cfg: AiConfig): Out => ({
  status: 200,
  json: { ai: aiOn(cfg), stt: aiOn(cfg) && !!cfg.stt.model },
});

const off: Out = { status: 503, json: { error: 'AI is off: set LLM_API_KEY (and LLM_BASE_URL) on the server' } };

export async function chat(cfg: AiConfig, raw: unknown): Promise<Out> {
  if (!aiOn(cfg)) return off;
  if (JSON.stringify(raw ?? {}).length > MAX_BODY) return { status: 413, json: { error: 'Request too large' } };
  const body = LlmBody.safeParse(raw);
  if (!body.success) return { status: 400, json: { error: z.prettifyError(body.error) } };
  const { messages, tools, json, retry } = body.data;
  const model = retry ? cfg.fallbackModel : cfg.model;
  const upstream = await llm(cfg, '/chat/completions', {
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
  if (!upstream) return { status: 502, json: { error: 'Could not reach the AI provider' } };
  const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: upstream.status, json: { ...data, energy: energyOf(upstream.headers) } };
}

export async function transcribe(cfg: AiConfig, audio: Uint8Array, contentType: string): Promise<Out> {
  if (!aiOn(cfg)) return off;
  if (!cfg.stt.model) return { status: 503, json: { error: 'Voice typing is off: set STT_MODEL' } };
  const type = contentType.split(';')[0]!;
  if (!audio.length) return { status: 400, json: { error: 'Send recorded audio as the request body' } };
  const form = new FormData();
  form.set('file', new Blob([new Uint8Array(audio)], { type }), `speech.${EXT[type] ?? 'webm'}`);
  form.set('model', cfg.stt.model);
  form.set('language', 'en');
  form.set('prompt', VOCAB);
  form.set('response_format', 'json');
  const upstream = await stt(cfg, { method: 'POST', body: form }).catch(() => undefined);
  if (!upstream) return { status: 502, json: { error: 'Could not reach the AI provider' } };
  const data = (await upstream.json().catch(() => ({}))) as { text?: string };
  return { status: upstream.status, json: upstream.ok ? { text: data.text ?? '' } : data };
}
