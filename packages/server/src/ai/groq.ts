// Everything that talks to Groq lives here, so the key and the model choice never leave the server.
export const GROQ = 'https://api.groq.com/openai/v1';

export interface AiConfig {
  key?: string;
  model: string;
  fallbackModel: string;
  fetch: typeof fetch;
}

export const configFromEnv = (env: NodeJS.ProcessEnv = process.env): AiConfig => ({
  key: env.GROQ_API_KEY || undefined,
  model: env.GROQ_MODEL ?? 'openai/gpt-oss-20b',
  fallbackModel: env.GROQ_FALLBACK_MODEL ?? 'openai/gpt-oss-120b',
  fetch,
});

export const groq = (cfg: AiConfig, path: string, init: RequestInit) =>
  cfg.fetch(GROQ + path, { ...init, headers: { authorization: `Bearer ${cfg.key}`, ...init.headers } });

// Groq reports resets as durations such as "690ms", "7.66s" or "2m59.56s".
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
