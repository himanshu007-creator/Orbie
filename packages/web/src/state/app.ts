import { toast } from 'sonner';
import type { Call, ChaosName, HomeDraft, Receipt, Reply, ToolName, ToolOut } from '@receipts/core';
import type { Session } from '../client/session.ts';
import type { Bus, GameEvent } from '../game/events.ts';
import { createGame, type Unlocked } from '../game/profile.ts';
import type { Chip } from '../ui/Dock.tsx';
import type { LiveDevice } from '../ui/types.ts';
import { applyMute, settings, sfx, sound, toggleMuted } from '../ui/sfx.ts';
import type { MascotState } from '../ui/Tally.tsx';
import { speak } from '../ui/voice.ts';
import { kv } from '../client/idb.ts';
import { hasWebGL2 } from '../scene/store.ts';
import type { GhostPlot } from '../ai/ghostPlot.ts';
import { applyConfig } from '../scene/layout.ts';
import { registerDevices } from '../ui/format.ts';
import { createStore } from './store.ts';

/** Where the simulated speaker sits: the bedroom when there is one, otherwise the first room. */
export const speakerRoom = (config?: HomeDraft) =>
  (config?.rooms.find((r) => r.id === 'bedroom') ?? config?.rooms[0])?.id ?? 'bedroom';

export interface AppState {
  config?: HomeDraft;
  devices: LiveDevice[];
  ghostIds: ReadonlySet<string>;
  /** What the ghost scan found, for the Ghosts tab. */
  ghosts: { id: string; name: string; count: number; periodMin?: number }[];
  tape: Receipt[];
  chain?: ToolOut<'receipts_timeline'>['chain'];
  freshId?: string;
  /** False until the first refresh lands, so receipts that already existed on load are not announced as new. */
  ready: boolean;
  said?: string;
  reply?: Reply;
  mascot: MascotState;
  busy: boolean;
  chips: Chip[];
  muted: boolean;
  /** Read every reply aloud, not only the ones that answer a spoken question. */
  speak: boolean;
  calm: boolean;
  naive: boolean;
  /** 3D diorama or the 2D floor plan. The 2D plan is also the fallback without WebGL2 and in Calm mode. */
  view: '3d' | '2d';
  sharing?: Receipt;
  lastCommand?: string;
  /** The story of the current haunting, shown in Orbie's speech bubble. */
  story?: Pick<GhostPlot, 'title' | 'story'>;
  /** Text a case hint put in the input box; `n` makes repeats of the same text count as new. */
  draft?: { text: string; n: number };
  /** Achievements waiting to be shown, oldest first. */
  unlocks: (Unlocked & { id: number })[];
}

// Suggestions name a real device from the home on stage, so they work in any home, not only the demo apartment.
const startChips = (devices: LiveDevice[]): Chip[] => {
  const lamp = devices.find((d) => d.kind === 'light') ?? devices[0];
  const name = lamp?.name.toLowerCase();
  return [
    { label: 'Lights off', say: 'lights off' },
    { label: 'Everything off', say: 'turn everything off' },
    ...(name ? [{ label: `Why did the ${name} turn on?`, say: `why did the ${name} turn on?` }] : []),
  ];
};

const find = <N extends ToolName>(calls: Call[], name: N) =>
  calls.find((c) => c.name === name)?.out as ToolOut<N> | undefined;

const chipsFor = (reply: Reply, devices: LiveDevice[], last?: string): Chip[] => {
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
  return startChips(devices);
};

export function createApp(session: Session, bus: Bus) {
  const store = createStore<AppState>({
    devices: [],
    ghostIds: new Set(),
    ghosts: [],
    tape: [],
    ready: false,
    mascot: 'idle',
    busy: false,
    chips: startChips([]),
    unlocks: [],
    speak: kv.get<boolean>('speak') ?? true,
    muted: sound.get().muted,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    naive: false,
    view: hasWebGL2() && !matchMedia('(prefers-reduced-motion: reduce)').matches ? '3d' : '2d',
  });

  // Calm mode and the mute toggle both silence sound; calm also drops confetti.
  const syncSound = () => {
    settings.calm = store.get().calm;
    applyMute();
  };
  syncSound();
  sound.subscribe(() => store.set({ muted: sound.get().muted }));
  let idleTimer = 0;
  const mood = (mascot: MascotState) => {
    store.set({ mascot });
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => store.set({ mascot: 'idle' }), 3000);
  };

  let unlockId = 0;
  const game = createGame(bus, {
    juice: (j) => {
      const sound = j.sfx && sfx[j.sfx];
      if (sound) setTimeout(sound, j.after ?? 0);
      if (j.haptic) navigator.vibrate?.(j.haptic);
      if (j.mascot) mood(j.mascot);
      if (j.confetti && !store.get().calm)
        void import('canvas-confetti').then((m) => m.default({ particleCount: 60, spread: 70, origin: { y: 0.7 } }));
    },
    toast: (text) => toast(text),
    unlock: (a) => {
      sfx.achievement();
      store.set((s) => ({ unlocks: [...s.unlocks, { ...a, id: ++unlockId }] }));
    },
    rankUp: (name) => {
      toast.success(`Rank up: ${name}`);
      sfx.levelUp();
      if (!store.get().calm) void import('canvas-confetti').then((m) => m.default({ particleCount: 60, spread: 90 }));
    },
  });

  const refresh = async () => {
    const [{ devices }, { receipts, chain }, { ghosts }] = await Promise.all([
      session.client.call('home_find', {}),
      session.client.call('receipts_timeline', {}),
      session.client.call('ghosts_scan', {}),
    ]);
    registerDevices(devices);
    store.set((s) => ({
      devices: devices as LiveDevice[],
      ghostIds: new Set(ghosts.map((g) => g.id)),
      ghosts: ghosts.map((g) => ({ id: g.id, name: g.name, count: g.count, periodMin: g.cycle?.periodMin })),
      tape: receipts,
      chain,
      ready: true,
      freshId: s.ready && receipts.at(-1)?.id !== s.tape.at(-1)?.id ? receipts.at(-1)?.id : s.freshId,
    }));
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
    store.set({ reply, chips: chipsFor(reply, store.get().devices, store.get().lastCommand) });
    if (reply.awaiting?.needs_confirmation) store.set({ mascot: 'idle' });
    await refresh();
    // Replies are read aloud by default; someone who talked to Orbie always gets spoken answers back.
    if ((store.get().speak || spoken) && !store.get().muted && !store.get().calm) speak(reply.text);
  };

  const publish = (...events: GameEvent[]) => bus.publish(...events);

  /** Loads the active home: its layout for the scene, its devices for names, then the live states. */
  const loadHome = async () => {
    const config = await session.home.get();
    applyConfig(config);
    store.set({ config });
    await refresh();
    // Until something has been said, the suggestions follow the home.
    if (!store.get().reply) store.set((s) => ({ chips: startChips(s.devices) }));
  };

  return {
    store,
    game,
    refresh,
    loadHome,
    ha: session.ha,
    saveHome: async (config: HomeDraft) => {
      await session.home.save(config);
      await loadHome();
      publish('homebuilt');
    },
    publish,
    send: (text: string, spoken: boolean) =>
      guard(async () => {
        sfx.tap();
        store.set({ said: text, story: undefined });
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
        const reply = await (naive && session.naive
          ? session.naive.say(text)
          : session.brain.say(text, speakerRoom(store.get().config)));
        if (!/\b(yes|undo|why|share|ghost)/i.test(text)) store.set({ lastCommand: text });
        await present(reply, spoken);
      }),
    confirm: () => guard(async () => present(await session.brain.confirm(), false)),
    cancel: () => store.set({ reply: session.brain.cancel(), mascot: 'idle' }),
    chaos: (name: ChaosName) =>
      guard(async () => {
        if (name === 'hourly_phantom') {
          // With a model behind the server the haunting is a plot; without one it is the preset, same code path.
          // zod and the plot schema load only when someone summons a ghost, keeping first load small.
          const { plotGhost, toPlot } = await import('../ai/ghostPlot.ts');
          const plot = await plotGhost(session.llm, store.get().devices);
          await session.admin.ghost(toPlot(plot));
          store.set({ story: { title: plot.title, story: plot.story } });
          bus.call({ phase: 'ghost', device: plot.id });
          publish('summoned');
        } else await session.admin.chaos(name);
        await refresh();
      }),
    fill: (text: string) => store.set((s) => ({ draft: { text, n: (s.draft?.n ?? 0) + 1 } })),
    toggleMuted,
    share: (r: Receipt) => store.set({ sharing: r }),
    toggleSpeak: () => {
      const speak = !store.get().speak;
      kv.set('speak', speak);
      store.set({ speak });
    },
    dismissUnlock: () => store.set((s) => ({ unlocks: s.unlocks.slice(1) })),
    toggleCalm: () => {
      store.set((s) => ({ calm: !s.calm, view: s.calm ? s.view : '2d' }));
      syncSound();
    },
    setView: (view: AppState['view']) => store.set({ view }),
    // A tap is still a command: it goes through plan and act, so it makes a receipt like speech would.
    tap: (d: LiveDevice) =>
      guard(async () => {
        sfx.tap();
        store.set({ said: `tap: ${d.name}` });
        const action =
          d.state === 'on' || d.state === 'unlocked'
            ? d.kind === 'lock'
              ? 'lock'
              : 'off'
            : d.kind === 'lock'
              ? 'unlock'
              : 'on';
        await present(await session.brain.command(action, d.name, 'tap', speakerRoom(store.get().config)), false);
      }),
    toggleNaive: () => store.set((s) => ({ naive: !s.naive })),
    closeShare: () => store.set({ sharing: undefined }),
  };
}
export type App = ReturnType<typeof createApp>;
