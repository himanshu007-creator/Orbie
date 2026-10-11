import { configFromEnv } from '../packages/server/src/ai/provider.ts';

// The same LLM_* / STT_* variables as the server and .env.example, set in the Vercel project settings.
export const cfg = configFromEnv();
export const send = ({ status, json }: { status: number; json: unknown }) => Response.json(json, { status });
