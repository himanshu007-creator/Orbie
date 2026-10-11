import {
  createEngine,
  createNaive,
  createBrain,
  localClient,
  memoryStorage,
  runChaos,
  type Brain,
  type ChaosName,
  type Reply,
  type ToolClient,
} from '@receipts/core';
import { mcpClient } from './mcp.ts';

export interface Admin {
  chaos(name: ChaosName): Promise<void>;
}
export interface Session {
  client: ToolClient;
  admin: Admin;
  brain: Brain;
  /** Only in local mode: the assistant without Receipts, for the "Receipts: OFF" switch. */
  naive?: { say(utterance: string): Promise<Reply> };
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
      admin: { chaos: (name) => runChaos(engine, name) },
      local: true,
    };
  }
  const client = await mcpClient('/mcp');
  return {
    client,
    brain: createBrain(wrap(client)),
    local: false,
    admin: {
      chaos: async (name) => {
        const r = await fetch(`/admin/chaos/${name}`, { method: 'POST' });
        if (!r.ok) throw new Error(await r.text());
      },
    },
  };
}
