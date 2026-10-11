import type { ToolName, ToolOut } from '@receipts/core';
import type { CallInfo } from '../game/events.ts';
import { sfx } from '../ui/sfx.ts';
import { DEVICE_POS, SHOTS, roomOf, type RoomSpec } from './layout.ts';
import { flyTo, mark, noteInput, scene, type MarkTone, type SceneState } from './store.ts';
import { DEVICES } from '@receipts/core';

const USER_WINS_MS = 3000;
const roomIdOf = (id: string) => DEVICES.find((d) => d.id === id)?.room;

/** What the camera should do for one thing that happened. Data, so a new beat is one more row. */
interface Beat {
  device: string;
  hold: number;
  then: 'room' | 'overview' | 'stay';
  dome?: boolean;
  shake?: boolean;
  cycle?: { id: string; periodMin: number };
}
type Done = { name: ToolName; out: object };
type Rule = { when: (c: Done) => boolean; beat: (c: Done) => Beat };

const out = <N extends ToolName>(c: Done) => c.out as ToolOut<N>;
const protectedIn = (c: Done) => out<'home_act'>(c).receipt?.excluded.find((x) => x.reason === 'protected')?.id;

// Order matters: the first rule that fits wins, so a fence outranks the plain receipt printed in the same call.
export const RULES: Rule[] = [
  {
    when: (c) => c.name === 'home_act' && !out<'home_act'>(c).collapsed && !!protectedIn(c),
    beat: (c) => ({ device: protectedIn(c)!, hold: 2200, then: 'room', dome: true }),
  },
  {
    when: (c) => c.name === 'home_act' && !out<'home_act'>(c).collapsed && out<'home_act'>(c).receipt.kind === 'action',
    beat: (c) => ({ device: out<'home_act'>(c).receipt.changes[0]!.id, hold: 1800, then: 'room' }),
  },
  {
    when: (c) => c.name === 'receipts_undo' && !!out<'receipts_undo'>(c).receipt,
    beat: (c) => ({ device: out<'receipts_undo'>(c).receipt!.changes[0]!.id, hold: 1500, then: 'room' }),
  },
  {
    when: (c) => c.name === 'receipts_why' && out<'receipts_why'>(c).answerability === 'unknown',
    beat: (c) => ({ device: out<'receipts_why'>(c).device_id, hold: 2500, then: 'room', shake: true }),
  },
  {
    when: (c) => c.name === 'receipts_why',
    beat: (c) => ({ device: out<'receipts_why'>(c).device_id, hold: 0, then: 'stay' }),
  },
  {
    when: (c) => c.name === 'ghosts_scan' && out<'ghosts_scan'>(c).ghosts.some((g) => g.cycle),
    beat: (c) => {
      const g = out<'ghosts_scan'>(c).ghosts.find((x) => x.cycle)!;
      return { device: g.id, hold: 3000, then: 'overview', cycle: { id: g.id, periodMin: g.cycle!.periodMin } };
    },
  },
];

// Devices a finished call touched, for Tally to fly to and the arcs to reach.
export const targetsOf = (c: Done): string[] => {
  const o = c.out as Partial<ToolOut<'home_plan'> & ToolOut<'home_act'> & ToolOut<'receipts_why'>>;
  if (c.name === 'home_plan') return o.targets?.map((t) => t.id) ?? [];
  if (o.receipt) return o.receipt.changes.map((x) => x.id);
  if (c.name === 'receipts_why' && o.device_id) return [o.device_id];
  if (c.name === 'ghosts_scan') return (c.out as ToolOut<'ghosts_scan'>).ghosts.map((g) => g.id);
  return [];
};

const toneOf = (c: Done): MarkTone => (c.name === 'receipts_why' ? 'ask' : c.name === 'ghosts_scan' ? 'ghost' : 'act');

const roomShot = (room?: RoomSpec) => (room ? SHOTS.room(room.center) : SHOTS.overview());

export function createDirector(opts: { calm(): boolean }) {
  let hold: ReturnType<typeof setTimeout> | undefined;
  const userActed = (since: number) => scene.get().lastUserInput > since;

  function play(beat: Beat) {
    const at = DEVICE_POS[beat.device];
    if (!at || performance.now() - scene.get().lastUserInput < USER_WINS_MS) return;
    clearTimeout(hold);
    const started = performance.now();
    const cut = opts.calm();
    const room = roomOf(roomIdOf(beat.device) ?? '');
    scene.set({ focusRoom: room?.id } satisfies Partial<SceneState>);
    flyTo(SHOTS.device(at), cut);
    if (beat.dome) {
      scene.set((s) => ({ domes: { ...s.domes, [beat.device]: performance.now() } }));
      sfx.pop();
    }
    if (beat.shake) scene.set({ shakeAt: performance.now() });
    if (beat.cycle) scene.set({ cycle: beat.cycle });
    if (beat.then === 'stay') return;
    hold = setTimeout(() => {
      if (userActed(started)) return;
      if (beat.then === 'overview') scene.set({ focusRoom: undefined, cycle: undefined });
      flyTo(beat.then === 'overview' ? SHOTS.overview() : roomShot(room), cut);
    }, beat.hold);
  }

  return {
    /** Feed every finished tool call here. */
    onCall(c: CallInfo) {
      if (c.phase === 'ghost') {
        mark([c.device], 'ghost');
        return play({ device: c.device, hold: 2500, then: 'room', shake: true });
      }
      if (c.phase === 'start')
        return scene.set({ tool: c.name, lastTool: c.name, arcsUntil: performance.now() + 4000 });
      scene.set({ tool: undefined, lastTool: c.name, target: targetsOf(c), arcsUntil: performance.now() + 1600 });
      const touched = targetsOf(c);
      if (touched.length) mark(touched, toneOf(c));
      const fenced = c.name === 'home_act' ? protectedIn(c) : undefined;
      if (fenced) mark([fenced], 'fence');
      const rule = RULES.find((r) => r.when(c));
      if (rule) play(rule.beat(c));
    },
    /** Any manual camera input counts as the user taking over. */
    userInput: noteInput,
  };
}
