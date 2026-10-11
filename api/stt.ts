import { transcribe } from '../packages/server/src/ai/handlers.ts';
import { cfg, send } from './_config.ts';

export const POST = async (req: Request) =>
  send(await transcribe(cfg, new Uint8Array(await req.arrayBuffer()), req.headers.get('content-type') ?? ''));
