import { status } from '../packages/server/src/ai/handlers.ts';
import { cfg, send } from './_config.ts';

export const GET = () => send(status(cfg));
