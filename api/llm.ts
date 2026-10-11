import { chat } from '../packages/server/src/ai/handlers.ts';
import { cfg, send } from './_config.ts';

export const POST = async (req: Request) => send(await chat(cfg, await req.json().catch(() => undefined)));
