import {
  createBrain,
  createEngine,
  createNaive,
  localClient,
  memoryStorage,
  phantom,
  runChaos,
  type Brain,
  type ChaosName,
  type PhantomPlot,
  type Reply,
  type ToolClient,
} from '@receipts/core';
import { createAiBrain } from '../ai/brain.ts';
import { aiAvailable, httpLlm, type Llm } from '../ai/llm.ts';
import { mcpClient } from './mcp.ts';

export interface Admin {
  chaos(name: ChaosName): Promise<void>;
  /** Plays one custom haunting (an AI plot or a preset). */
  ghost(plot: PhantomPlot): Promise<void>;
}
export interface Session {
  client: ToolClient;
  admin: Admin;
  brain: Brain;
  /** Only in local mode: the assistant without Receipts, for the "Receipts: OFF" switch. */
  naive?: { say(utterance: string): Promise<Reply> };
  /** Set when the server holds a Groq key; the model is reached only through the server. */
  llm?: Llm;
  local: boolean;
}

/** `wrap` decorates only the assistant's tool calls (the game listens there); SimShow's own refresh calls stay raw. */
export async function createSession(wrap: (c: ToolClient) => ToolClient): Promise<Session> {
  if (import.meta.env.VITE_MODE === 'local') {
    const engine = await createEngine(memoryStorage(), { tone: 'receipts' });
    const client = localClient(engine);
    return {
      client,
      brain: createBrain(wrap(client)),
      naive: createNaive(engine.home),
      admin: {
        chaos: (name) => runChaos(engine, name),
        ghost: async (plot) => {
          phantom(engine.home, engine.clock, plot);
          await engine.ledger.idle();
        },
      },
      local: true,
    };
  }
  const client = await mcpClient('/mcp');
  const wrapped = wrap(client);
  const rules = createBrain(wrapped);
  const llm = (await aiAvailable()) ? httpLlm : undefined;
  const post = async (path: string, body?: unknown) => {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) throw new Error(await r.text());
  };
  return {
    client,
    brain: llm ? createAiBrain({ rules, client: wrapped, llm }) : rules,
    llm,
    local: false,
    admin: { chaos: (name) => post(`/admin/chaos/${name}`), ghost: (plot) => post('/admin/ghost', plot) },
  };
}
