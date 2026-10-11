import type { Call, ChaosName, Receipt, Reply, ToolName, ToolOut } from '@receipts/core';
import type { Session } from '../client/session.ts';
import type { LiveDevice } from '../ui/House.tsx';
import type { Chip } from '../ui/Dock.tsx';
import type { MascotState } from '../ui/Tally.tsx';
import { sfx, settings } from '../ui/sfx.ts';
import { speak } from '../ui/voice.ts';
import { createStore } from './store.ts';

export const SPEAKER_ROOM = 'bedroom';

export interface AppState {
  devices: LiveDevice[];
  ghostIds: ReadonlySet<string>;
  tape: Receipt[];
  chain?: ToolOut<'receipts_timeline'>['chain'];
  freshId?: string;
  said?: string;
  reply?: Reply;
  mascot: MascotState;
  busy: boolean;
  chips: Chip[];
  muted: boolean;
  calm: boolean;
  naive: boolean;
  sharing?: Receipt;
  lastCommand?: string;
}

const START_CHIPS: Chip[] = [
  { label: 'Lights off', say: 'lights off' },
  { label: 'Everything off', say: 'turn everything off' },
  { label: 'Why did the hallway lamp turn on?', say: 'why did the hallway lamp turn on?' },
];

const find = <N extends ToolName>(calls: Call[], name: N) =>
  calls.find((c) => c.name === name)?.out as ToolOut<N> | undefined;

const chipsFor = (reply: Reply, last?: string): Chip[] => {
  const act = find(reply.calls, 'home_act');
  const why = find(reply.calls, 'receipts_why');
  const ghosts = find(reply.calls, 'ghosts_scan');
  if (find(reply.calls, 'receipts_undo')?.receipt)
    return [
      { label: 'Do it again', say: last ?? 'lights off' },
      { label: 'Show receipt tape', say: 'show the tape' },
    ];
  if (act?.receipt.kind === 'action')
    return [
      { label: 'Why?', say: 'why did that happen?' },
      { label: 'Undo', say: 'undo that' },
      { label: 'Share', say: 'share that' },
    ];
  if (why?.answerability === 'unknown')
    return [
      { label: 'Show ghosts', say: 'show ghosts' },
      { label: 'Try "lights off"', say: 'lights off' },
    ];
  if (ghosts?.ghosts.some((g) => g.cycle))
    return [
      { label: 'Why did it happen?', say: `why did the ${ghosts.ghosts[0]!.name.toLowerCase()} change?` },
      { label: 'Share', say: 'share that' },
    ];
  return START_CHIPS;
};

const mascotFor = (reply: Reply): MascotState => {
  if (find(reply.calls, 'receipts_why')?.answerability === 'unknown') return 'unsure';
  const printed =
    find(reply.calls, 'home_act')?.receipt.kind === 'action' || find(reply.calls, 'receipts_undo')?.receipt;
  return printed || find(reply.calls, 'ghosts_scan')?.ghosts.some((g) => g.cycle) ? 'happy' : 'idle';
};

export function createApp(session: Session) {
  const store = createStore<AppState>({
    devices: [],
    ghostIds: new Set(),
    tape: [],
    mascot: 'idle',
    busy: false,
    chips: START_CHIPS,
    muted: false,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    naive: false,
  });

  const refresh = async () => {
    const [{ devices }, { receipts, chain }, { ghosts }] = await Promise.all([
      session.client.call('home_find', {}),
      session.client.call('receipts_timeline', {}),
      session.client.call('ghosts_scan', {}),
    ]);
    store.set((s) => ({
      devices: devices as LiveDevice[],
      ghostIds: new Set(ghosts.map((g) => g.id)),
      tape: receipts,
      chain,
      freshId: receipts.at(-1)?.id !== s.tape.at(-1)?.id ? receipts.at(-1)?.id : s.freshId,
    }));
  };

  const cues = (reply: Reply) => {
    const printed = find(reply.calls, 'home_act');
    if (printed && !printed.collapsed) (sfx.print(), setTimeout(sfx.stamp, 500));
    else if (find(reply.calls, 'receipts_undo')?.receipt) sfx.ding();
    if (
      find(reply.calls, 'receipts_why')?.answerability === 'unknown' ||
      find(reply.calls, 'ghosts_scan')?.ghosts.length
    )
      sfx.ghost();
  };

  const guard = async (work: () => Promise<void>) => {
    store.set({ busy: true, mascot: 'thinking' });
    try {
      await work();
    } catch (e) {
      sfx.error();
      store.set({ reply: { text: e instanceof Error ? e.message : String(e), calls: [] }, mascot: 'idle' });
    } finally {
      store.set({ busy: false });
    }
  };

  const present = async (reply: Reply, spoken: boolean) => {
    cues(reply);
    store.set({ reply, chips: chipsFor(reply, store.get().lastCommand), mascot: mascotFor(reply) });
    await refresh();
    if (spoken && !settings.muted) speak(reply.text);
  };

  return {
    store,
    refresh,
    send: (text: string, spoken: boolean) =>
      guard(async () => {
        sfx.tap();
        store.set({ said: text });
        if (/\bshare\b/i.test(text)) {
          const r = store.get().tape.findLast((x) => x.kind !== 'observed') ?? store.get().tape.at(-1);
          store.set({
            mascot: 'idle',
            reply: { text: r ? 'Here is a redacted copy you can share.' : 'There is nothing to share yet.', calls: [] },
            sharing: r,
          });
          return;
        }
        const { naive } = store.get();
        const reply = await (naive && session.naive ? session.naive.say(text) : session.brain.say(text, SPEAKER_ROOM));
        if (!/\b(yes|undo|why|share|ghost)/i.test(text)) store.set({ lastCommand: text });
        await present(reply, spoken);
      }),
    confirm: () => guard(async () => present(await session.brain.confirm(), false)),
    cancel: () => store.set({ reply: session.brain.cancel(), mascot: 'idle' }),
    chaos: (name: ChaosName) =>
      guard(async () => {
        await session.admin.chaos(name);
        await refresh();
        if (name === 'hourly_phantom') (sfx.ghost(), store.set({ mascot: 'unsure' }));
      }),
    toggleMuted: () => {
      settings.muted = !settings.muted;
      store.set({ muted: settings.muted });
    },
    toggleCalm: () => store.set((s) => ({ calm: !s.calm })),
    toggleNaive: () => store.set((s) => ({ naive: !s.naive })),
    closeShare: () => store.set({ sharing: undefined }),
  };
}
export type App = ReturnType<typeof createApp>;
