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
  model: env.GROQ_MODEL ?? 'llama-3.1-8b-instant',
  fallbackModel: env.GROQ_FALLBACK_MODEL ?? 'openai/gpt-oss-20b',
  fetch,
});

export const groq = (cfg: AiConfig, path: string, init: RequestInit) =>
  cfg.fetch(GROQ + path, { ...init, headers: { authorization: `Bearer ${cfg.key}`, ...init.headers } });

// Groq reports resets as durations such as "7.66s" or "2m59.56s".
export const parseReset = (v: string | null) => {
  const m = v?.match(/^(?:(\d+)m)?(?:([\d.]+)s)?$/);
  return m ? (Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 1000 : undefined;
};

export interface Energy {
  remainingTokens?: number;
  resetMs?: number;
}
export const energyOf = (h: Headers): Energy => {
  const left = h.get('x-ratelimit-remaining-tokens');
  return {
    remainingTokens: left === null ? undefined : Number(left),
    resetMs: parseReset(h.get('x-ratelimit-reset-tokens')),
  };
};
