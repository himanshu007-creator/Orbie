import { drained, noteEnergy, type Energy } from './energy.ts';
import type { ChatTool } from './compact.ts';

export interface Msg {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null;
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}
export interface LlmOptions {
  json?: boolean;
  retry?: boolean;
}
export type Llm = (messages: Msg[], tools?: ChatTool[], options?: LlmOptions) => Promise<Msg>;

export class RateLimited extends Error {
  constructor() {
    super('Orbie is catching her breath');
  }
}

interface Reply {
  choices?: { message: Msg }[];
  usage?: { total_tokens: number };
  energy?: Energy;
  error?: string | { message?: string };
}

export const aiStatus = () =>
  fetch('/api/status')
    .then((r) => r.json() as Promise<{ ai: boolean; stt: boolean }>)
    .catch(() => ({ ai: false, stt: false }));

/** One chat call through our server. A rejected request is retried once on the fallback model. */
export const httpLlm: Llm = async (messages, tools, options = {}) => {
  const res = await fetch('/api/llm', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages, tools, json: options.json, retry: options.retry }),
  });
  const data = (await res.json().catch(() => ({}))) as Reply;
  noteEnergy(data.energy, data.usage?.total_tokens);
  if (res.status === 429) {
    drained(data.energy?.resetMs);
    throw new RateLimited();
  }
  if (res.status === 400 && !options.retry) return httpLlm(messages, tools, { ...options, retry: true });
  const message = data.choices?.[0]?.message;
  if (!res.ok || !message)
    throw new Error(typeof data.error === 'string' ? data.error : (data.error?.message ?? 'The AI could not answer'));
  return message;
};
