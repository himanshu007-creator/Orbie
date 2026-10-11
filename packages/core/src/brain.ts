import type { Action } from './schemas.ts';
import type { ToolClient, ToolIn, ToolName, ToolOut } from './tools.ts';

export type Call = { [N in ToolName]: { name: N; out: ToolOut<N> } }[ToolName];
export interface Reply {
  text: string;
  calls: Call[];
  /** Set while a plan waits for the user to confirm it. */
  awaiting?: ToolOut<'home_plan'>;
  /** True when no rule recognised the words, so a smarter brain may take over. */
  unmatched?: boolean;
  /** Which brain answered: a rule (instant, zero tokens) or the language model. */
  via?: 'rules' | 'ai';
}
export interface Brain {
  say(utterance: string, room?: string): Promise<Reply>;
  confirm(): Promise<Reply>;
  cancel(): Reply;
  /** Plan then act on one command. Used by the rules, by taps and by the AI, so there is one confirm path. */
  command(action: Action, targetText: string, utterance: string, room?: string): Promise<Reply>;
  /** Park a plan that needs a human confirmation; only `confirm()` can release it. */
  hold(plan: ToolOut<'home_plan'>): void;
}

// "Why did it turn ON?" assumes something happened. Pass that assumption on so the answer can say when it did not.
const ON_WORDS = /\b(turn(?:ed|s)?|switch(?:ed|es)?|came|come|comes|went|goes|powered|lit)\s+(?:itself\s+)?on\b/i;
const OFF_WORDS = /\b(turn(?:ed|s)?|switch(?:ed|es)?|came|come|comes|went|goes|powered|shut)\s+(?:itself\s+)?off\b/i;
const claimOf = (text: string) => (ON_WORDS.test(text) ? 'on' : OFF_WORDS.test(text) ? 'off' : undefined);

const HELP = 'Try "lights off", "why did the hallway lamp turn on?", "undo that" or "show ghosts".';
const YES = /^(yes|yep|yeah|confirm|do it|go ahead|ok|okay)\b/i;
const NO = /^(no|nope|cancel|stop|never mind)\b/i;
const FIND = /^(what|which|list|find)\b|\b(can|does|is)\b.*\b(brew|control|support)\b.*\?$/i;
const ACTIONS: [RegExp, Action][] = [
  [/\bunlock\b/i, 'unlock'],
  [/\block\b/i, 'lock'],
  [/\b(off|shut|stop)\b/i, 'off'],
  [/\b(on|start|brew|make)\b/i, 'on'],
];

export function createBrain(client: ToolClient): Brain {
  let pending: ToolOut<'home_plan'> | undefined;

  const run = async <N extends ToolName>(calls: Call[], name: N, args: ToolIn<N>) => {
    const out = await client.call(name, args);
    calls.push({ name, out } as Call);
    return out;
  };
  const guard = async (work: (calls: Call[]) => Promise<string>): Promise<Reply> => {
    const calls: Call[] = [];
    try {
      return { text: await work(calls), calls, awaiting: pending };
    } catch (e) {
      return { text: e instanceof Error ? e.message : String(e), calls };
    }
  };

  const act = async (calls: Call[], plan: ToolOut<'home_plan'>) =>
    (await run(calls, 'home_act', { plan_id: plan.plan_id, confirm_token: plan.confirm_token })).speakable;

  const confirm = () =>
    guard(async (calls) => {
      const plan = pending;
      pending = undefined;
      return plan ? act(calls, plan) : 'There is nothing waiting for confirmation.';
    });

  const planAndAct = async (calls: Call[], action: Action, targetText: string, utterance: string, room?: string) => {
    const plan = await run(calls, 'home_plan', { action, target_text: targetText, utterance, origin_room: room });
    if (plan.needs_confirmation) {
      pending = plan;
      return plan.speakable;
    }
    return act(calls, plan);
  };
  const command = (action: Action, targetText: string, utterance: string, room?: string) =>
    guard((calls) => planAndAct(calls, action, targetText, utterance, room));

  const cancel = (): Reply => {
    pending = undefined;
    return { text: 'Okay, I left everything as it was.', calls: [] };
  };

  return {
    confirm,
    cancel,
    command,
    hold: (plan) => {
      pending = plan;
    },
    async say(utterance, room) {
      if (pending && YES.test(utterance.trim())) return confirm();
      if (pending && NO.test(utterance.trim())) return cancel();
      pending = undefined;
      let unmatched = false;
      const reply = await guard(async (calls) => {
        if (/\bundo\b/i.test(utterance)) return (await run(calls, 'receipts_undo', {})).speakable;
        if (/\b(ghosts?|unexplained|haunt\w*)\b/i.test(utterance))
          return (await run(calls, 'ghosts_scan', {})).speakable;
        if (/\b(timeline|tape|history|what happened)\b/i.test(utterance))
          return (await run(calls, 'receipts_timeline', {})).speakable;
        if (/\b(why|who)\b/i.test(utterance)) {
          const claimed_change = claimOf(utterance);
          const w = await run(calls, 'receipts_why', { device: utterance, claimed_change }).catch((e: Error) => {
            // Only "no device named" falls back to "the latest change"; other errors are real.
            if (!e.message.startsWith('No device matches')) throw e;
            return run(calls, 'receipts_why', {});
          });
          return w.speakable;
        }
        if (FIND.test(utterance.trim())) return (await run(calls, 'home_find', {})).speakable;
        const action = ACTIONS.find(([re]) => re.test(utterance))?.[1];
        if (!action) {
          unmatched = true;
          return HELP;
        }
        return planAndAct(calls, action, utterance, utterance, room);
      });
      return unmatched ? { ...reply, unmatched } : reply;
    },
  };
}
