import type { ToolClient, ToolIn, ToolName, ToolOut } from '@receipts/core';

export type GameEvent =
  | 'receipt'
  | 'fenced'
  | 'confirm_asked'
  | 'confirmed'
  | 'undone'
  | 'unexplained'
  | 'summoned'
  | 'cycle'
  | 'shared'
  | 'homebuilt'
  | 'boss'
  | `bench:${string}`
  | `case:${string}`;

// Tool results become events exactly once, here. Everything else (XP, cases, stamps, juice) listens to the bus.
export const toEvents = <N extends ToolName>(name: N, args: ToolIn<N>, o: ToolOut<N>): GameEvent[] => {
  if (name === 'home_plan') return (o as ToolOut<'home_plan'>).needs_confirmation ? ['confirm_asked'] : [];
  if (name === 'home_act') {
    const { receipt, collapsed } = o as ToolOut<'home_act'>;
    if (collapsed || receipt.kind !== 'action') return [];
    return [
      'receipt',
      ...(receipt.excluded.some((x) => x.reason === 'protected') ? (['fenced'] as const) : []),
      ...((args as ToolIn<'home_act'>).confirm_token ? (['confirmed'] as const) : []),
    ];
  }
  if (name === 'receipts_why') return (o as ToolOut<'receipts_why'>).answerability === 'unknown' ? ['unexplained'] : [];
  if (name === 'ghosts_scan') return (o as ToolOut<'ghosts_scan'>).ghosts.some((g) => g.cycle) ? ['cycle'] : [];
  if (name === 'receipts_undo') return (o as ToolOut<'receipts_undo'>).receipt ? ['undone'] : [];
  return [];
};

/** One tool call as the world sees it: the camera, Tally and the arcs react to these, the game to the events. */
export type CallInfo =
  | { phase: 'start'; name: ToolName }
  | { phase: 'done'; name: ToolName; out: object }
  | { phase: 'ghost'; device: string };

export interface Bus {
  publish(...events: GameEvent[]): void;
  subscribe(l: (e: GameEvent) => void): () => void;
  call(info: CallInfo): void;
  onCall(l: (c: CallInfo) => void): () => void;
}

export const createBus = (): Bus => {
  const ls = new Set<(e: GameEvent) => void>();
  const calls = new Set<(c: CallInfo) => void>();
  return {
    publish: (...events) => events.forEach((e) => ls.forEach((l) => l(e))),
    subscribe: (l) => (ls.add(l), () => ls.delete(l)),
    call: (info) => calls.forEach((l) => l(info)),
    onCall: (l) => (calls.add(l), () => calls.delete(l)),
  };
};

export const gameMiddleware = (client: ToolClient, bus: Bus): ToolClient => ({
  call: async (name, args) => {
    bus.call({ phase: 'start', name });
    const out = await client.call(name, args);
    bus.call({ phase: 'done', name, out });
    bus.publish(...toEvents(name, args, out));
    return out;
  },
});
