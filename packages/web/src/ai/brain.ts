import type { Brain, Call, Reply, ToolClient, ToolName, ToolOut } from '@receipts/core';
import { compact, chatTools, type ChatTool } from './compact.ts';
import { isLow } from './energy.ts';
import { guard } from './guard.ts';
import { RateLimited, type Llm, type Msg } from './llm.ts';

const SYSTEM = `You are Orbie, a friendly ghost who runs a smart home through tools.
Always call home_plan before changing any device (it changes nothing), then home_act with its plan_id.
Pass the user's exact words as utterance and their room as origin_room.
Ask "why did X happen" with receipts_why; "did anything weird happen" with ghosts_scan; "undo" with receipts_undo.
Never claim the user asked for something unless a tool says so. If a tool says unknown, say you can't tell and won't guess.
Reply in at most two short sentences.`;

const MAX_ROUNDS = 3;
const parseArgs = (raw: string): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse(raw || '{}');
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

export interface AiDeps {
  rules: Brain;
  /** The wrapped client, so XP, juice and the camera see the AI's tool calls like any others. */
  client: ToolClient;
  llm: Llm;
  tools?: ChatTool[];
}

/**
 * Rules first (zero tokens); the model only gets words no rule recognised. It plans and acts through the same MCP
 * tools, but it can never confirm: a plan that needs confirmation is parked in the rules brain, whose only way out is
 * the hold-to-confirm gesture.
 */
export function createAiBrain({ rules, client, llm, tools = chatTools() }: AiDeps): Brain {
  const known = new Set(tools.map((t) => t.function.name));
  const history: Msg[] = [];

  async function think(text: string, room: string | undefined): Promise<Reply> {
    const msgs: Msg[] = [{ role: 'system', content: SYSTEM }, ...history.slice(-6), { role: 'user', content: text }];
    const calls: Call[] = [];
    const plans = new Map<string, ToolOut<'home_plan'>>();
    const facts: string[] = [];
    const held = (plan: ToolOut<'home_plan'>): Reply => {
      rules.hold(plan);
      return { text: plan.speakable, calls, awaiting: plan, via: 'ai' };
    };

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const m = await llm(msgs, tools);
      if (!m.tool_calls?.length) {
        const said = (m.content ?? '').trim();
        const reply = said && guard(said, facts.join(' ')) ? said : (facts.at(-1) ?? 'Done.');
        // Only the last three exchanges of plain text are kept; tool messages never go back to the model.
        history.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
        history.splice(0, Math.max(0, history.length - 6));
        return { text: reply, calls, via: 'ai' };
      }
      msgs.push(m);
      for (const c of m.tool_calls) {
        const name = c.function.name;
        const args = parseArgs(c.function.arguments);
        delete args.confirm_token; // the model has no way to send one
        if (name === 'home_plan')
          Object.assign(args, { utterance: args.utterance ?? text, origin_room: args.origin_room ?? room });
        let content: string;
        try {
          if (!known.has(name)) throw new Error(`Unknown tool ${name}`);
          const out = await client.call(name as ToolName, args as never);
          calls.push({ name, out } as Call);
          facts.push(out.speakable);
          if (name === 'home_plan') {
            const plan = out as ToolOut<'home_plan'>;
            plans.set(plan.plan_id, plan);
            if (plan.needs_confirmation) return held(plan);
          }
          content = compact(out);
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          const plan = plans.get(String(args.plan_id));
          if (name === 'home_act' && message.startsWith('Confirmation required') && plan) return held(plan);
          content = message; // the fix hint in the error gives the model one chance to correct itself
        }
        msgs.push({ role: 'tool', tool_call_id: c.id, content });
      }
    }
    return { text: 'I could not finish that. Try rephrasing?', calls, via: 'ai' };
  }

  return {
    ...rules,
    async say(text, room) {
      const first = await rules.say(text, room);
      if (!first.unmatched) return { ...first, via: 'rules' };
      if (isLow())
        return {
          ...first,
          text: 'Orbie is low on spirit energy, so I only understand the basics for a moment.',
          via: 'rules',
        };
      try {
        return await think(text, room);
      } catch (e) {
        return { ...first, text: e instanceof RateLimited ? e.message : first.text, via: 'rules' };
      }
    },
  };
}
