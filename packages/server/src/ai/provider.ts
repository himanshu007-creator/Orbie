// Everything that talks to the language model lives here, so the key and the model choice never leave the server.
// Any OpenAI-compatible endpoint works (OpenAI, Groq, OpenRouter, Together, Ollama, LM Studio, vLLM...).
export const GROQ_URL = 'https://api.groq.com/openai/v1';

export interface AiConfig {
  baseUrl: string;
  key?: string;
  model: string;
  fallbackModel: string;
  /** Speech-to-text goes to the same provider unless told otherwise; empty means voice typing is off. */
  stt: { baseUrl: string; key?: string; model: string };
  fetch: typeof fetch;
}

const trim = (u: string) => u.replace(/\/+$/, '');
const first = (...v: (string | undefined)[]) => v.find((x) => x !== undefined && x !== '');

/** LLM_* wins; the older GROQ_* names still work, so an existing .env keeps running. */
export const configFromEnv = (env: NodeJS.ProcessEnv = process.env): AiConfig => {
  const baseUrl = trim(first(env.LLM_BASE_URL, GROQ_URL)!);
  const key = first(env.LLM_API_KEY, env.GROQ_API_KEY);
  const model = first(env.LLM_MODEL, env.GROQ_MODEL, 'openai/gpt-oss-20b')!;
  const onGroq = baseUrl === GROQ_URL;
  return {
    baseUrl,
    key,
    model,
    fallbackModel: first(env.LLM_FALLBACK_MODEL, env.GROQ_FALLBACK_MODEL, onGroq ? 'openai/gpt-oss-120b' : model)!,
    stt: {
      baseUrl: trim(first(env.STT_BASE_URL, baseUrl)!),
      key: first(env.STT_API_KEY, key),
      model: env.STT_MODEL ?? (onGroq ? 'whisper-large-v3-turbo' : baseUrl.includes('openai.com') ? 'whisper-1' : ''),
    },
    fetch,
  };
};

export const llm = (cfg: AiConfig, path: string, init: RequestInit) =>
  cfg.fetch(cfg.baseUrl + path, {
    ...init,
    headers: { ...(cfg.key ? { authorization: `Bearer ${cfg.key}` } : {}), ...init.headers },
  });
export const stt = (cfg: AiConfig, init: RequestInit) =>
  cfg.fetch(cfg.stt.baseUrl + '/audio/transcriptions', {
    ...init,
    headers: { ...(cfg.stt.key ? { authorization: `Bearer ${cfg.stt.key}` } : {}), ...init.headers },
  });

// Providers that report limits (Groq does) send resets as durations such as "690ms", "7.66s" or "2m59.56s".
const UNIT_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000 } as const;
export const parseReset = (v: string | null) => {
  if (!v) return undefined;
  const parts = [...v.matchAll(/([\d.]+)(ms|s|m|h)/g)];
  return parts.length
    ? parts.reduce((n, [, num, unit]) => n + Number(num) * UNIT_MS[unit as keyof typeof UNIT_MS], 0)
    : undefined;
};

export interface Energy {
  remainingTokens?: number;
  limitTokens?: number;
  resetMs?: number;
}
export const energyOf = (h: Headers): Energy => {
  const num = (k: string) => (h.get(k) === null ? undefined : Number(h.get(k)));
  return {
    remainingTokens: num('x-ratelimit-remaining-tokens'),
    limitTokens: num('x-ratelimit-limit-tokens'),
    resetMs: parseReset(h.get('x-ratelimit-reset-tokens')),
  };
};

// gpt-oss models think before answering; low effort keeps that from eating the small token budget.
export const modelOptions = (model: string) => (model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {});
