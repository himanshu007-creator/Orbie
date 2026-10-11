import {
  DEMO_CONFIG,
  HomeConfig,
  createBrain,
  createEngine,
  createNaive,
  localClient,
  homeFromConfig,
  phantom,
  runChaos,
  type Brain,
  type ChaosName,
  type HomeDraft,
  type PhantomPlot,
  type Reply,
  type ToolClient,
} from '@receipts/core';
import { createAiBrain } from '../ai/brain.ts';
import { aiStatus, httpLlm, type Llm } from '../ai/llm.ts';
import { buildDemoHome, demoLink, serverLink, type HaLink } from './ha.ts';
import { idbStorage, kv } from './idb.ts';
import { mcpClient } from './mcp.ts';

export interface Admin {
  chaos(name: ChaosName): Promise<void>;
  /** Plays one custom haunting (an AI plot or a preset). */
  ghost(plot: PhantomPlot): Promise<void>;
}
export interface HomeStore {
  get(): Promise<HomeDraft>;
  /** Validates, stores and activates a home. The ledger is kept; old receipts still verify. */
  save(config: HomeDraft): Promise<void>;
}
export interface Session {
  home: HomeStore;
  ha: HaLink;
  client: ToolClient;
  admin: Admin;
  brain: Brain;
  /** Only in local mode: the assistant without Receipts, for the "Receipts: OFF" switch. */
  naive?: { say(utterance: string): Promise<Reply> };
  /** Set when the server has an AI provider configured; the model is reached only through the server. */
  llm?: Llm;
  /** The provider can transcribe speech; if not, the browser's own recogniser is used. */
  stt?: boolean;
  local: boolean;
}

const HOME_KEY = 'home';
// A bad or missing saved home just means the demo apartment.
const readLocalHome = (): HomeDraft | undefined => {
  const saved = HomeConfig.safeParse(kv.get(HOME_KEY));
  return saved.success ? saved.data : undefined;
};

/** `wrap` decorates only the assistant's tool calls (the game listens there); SimShow's own refresh calls stay raw. */
export async function createSession(wrap: (c: ToolClient) => ToolClient): Promise<Session> {
  const status = await aiStatus();
  const llm = status.ai ? httpLlm : undefined;
  if (import.meta.env.VITE_MODE === 'local') {
    const stored = readLocalHome();
    const engine = await createEngine(idbStorage(), {
      tone: 'receipts',
      home: stored && (await buildDemoHome(stored)),
    });
    const client = localClient(engine);
    const wrapped = wrap(client);
    const rules = createBrain(wrapped);
    return {
      ha: demoLink,
      home: {
        get: async () => readLocalHome() ?? DEMO_CONFIG,
        save: async (config) => {
          const valid = HomeConfig.parse(config);
          kv.set(HOME_KEY, valid);
          engine.setHome(await buildDemoHome(valid));
        },
      },
      client,
      brain: llm ? createAiBrain({ rules, client: wrapped, llm }) : rules,
      llm,
      stt: status.stt,
      // The assistant without Receipts follows whichever home is on stage.
      naive: { say: (utterance) => createNaive(engine.home).say(utterance) },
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
  const send = async (path: string, body?: unknown, method = 'POST') => {
    const r = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!r.ok) throw new Error(await r.text());
  };
  return {
    ha: serverLink,
    home: {
      // If the server is older or unreachable the house must not vanish: fall back to the demo apartment.
      get: () =>
        fetch('/api/home')
          .then((r) => r.json() as Promise<{ config: HomeDraft }>)
          .then((b) => HomeConfig.parse(b.config))
          .catch(() => DEMO_CONFIG),
      save: (config) => send('/api/home', config, 'PUT'),
    },
    client,
    brain: llm ? createAiBrain({ rules, client: wrapped, llm }) : rules,
    llm,
    stt: status.stt,
    local: false,
    admin: { chaos: (name) => send(`/admin/chaos/${name}`), ghost: (plot) => send('/admin/ghost', plot) },
  };
}
