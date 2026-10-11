import type { GameEvent } from './events.ts';
import type { Cue } from '../ui/sfx.ts';
import type { MascotState } from '../ui/Tally.tsx';
import type { StampKind } from '../ui/format.ts';

export interface Achievement {
  id: string;
  on: GameEvent;
  xp: number;
  stamp?: string;
  label: string;
}

export const CASES = [
  {
    id: 'c1',
    title: 'The Grow-Light Incident',
    steps: [{ on: 'fenced', hint: 'Say "lights off" and watch the grow plug get fenced', chip: 'lights off' }],
  },
  {
    id: 'c2',
    title: 'The 2 AM Visitor',
    steps: [
      { on: 'summoned', hint: 'Tap "Summon a ghost" under the house' },
      { on: 'unexplained', hint: 'Ask why the hallway lamp turned on', chip: 'why did the hallway lamp turn on?' },
      { on: 'cycle', hint: 'Ask Orbie to show the ghosts', chip: 'show ghosts' },
    ],
  },
  {
    id: 'c3',
    title: 'Oops',
    steps: [
      { on: 'confirm_asked', hint: 'Say "turn everything off"', chip: 'turn everything off' },
      { on: 'confirmed', hint: 'Hold the Confirm button for a moment' },
      { on: 'undone', hint: 'Now take it back: "undo that"', chip: 'undo that' },
    ],
  },
  {
    id: 'c4',
    title: 'Show & Tell',
    steps: [{ on: 'shared', hint: 'Share a receipt: swipe it right, or say "share that"', chip: 'share that' }],
  },
] as const satisfies readonly {
  id: string;
  title: string;
  steps: readonly { on: GameEvent; hint: string; chip?: string }[];
}[];

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', on: 'receipt', xp: 50, stamp: 'VERIFIED', label: 'First receipt printed' },
  { id: 'fence', on: 'fenced', xp: 30, stamp: 'FENCED', label: 'Saw a protected device fenced' },
  { id: 'confirm', on: 'confirmed', xp: 40, label: 'Confirmed a risky plan' },
  { id: 'undo', on: 'undone', xp: 30, stamp: 'UNDONE', label: 'Undid an action' },
  { id: 'unexplained', on: 'unexplained', xp: 0, stamp: 'UNEXPLAINED', label: 'Got an honest "I can\'t tell"' },
  { id: 'ghost', on: 'cycle', xp: 100, stamp: 'GHOSTBUSTED', label: 'Spotted a ghost cycle' },
  { id: 'share', on: 'shared', xp: 40, stamp: 'SHOW & TELL', label: 'Shared a redacted receipt' },
  ...CASES.map((c) => ({ id: c.id, on: `case:${c.id}` as const, xp: 150, label: `Cleared case: ${c.title}` })),
  { id: 'builder', on: 'homebuilt', xp: 50, stamp: 'HOME BUILDER', label: 'Built your own home' },
  { id: 'boss', on: 'boss', xp: 0, stamp: 'BOSS RUSH', label: 'Cleared every bench level' },
];

// Bench levels are open-ended (the bench package owns the list), so they share one rule instead of one row each.
export const BENCH_XP = 25;
export const xpFor = (e: GameEvent) =>
  ACHIEVEMENTS.find((a) => a.on === e)?.xp ?? (e.startsWith('bench:') ? BENCH_XP : 0);

/** Every stamp in the book, with how to earn it. Locked stamps show this, so nothing is a mystery. */
export const STAMP_INFO = {
  VERIFIED: { how: 'Print your first receipt.', try: 'Say "lights off".' },
  FENCED: {
    how: 'Watch a protected device get fenced.',
    try: 'Say "turn everything off" and look for the freezer and grow lights.',
  },
  UNEXPLAINED: { how: 'Get an honest "I can\'t tell".', try: 'Ask why about something no command caused.' },
  UNDONE: { how: 'Undo an action.', try: 'Do something, then say "undo that".' },
  GHOSTBUSTED: { how: 'Spot a ghost cycle.', try: 'Open the Playground, summon a ghost, then ask "any ghosts?".' },
  'SHOW & TELL': { how: 'Share a redacted receipt.', try: 'Say "share that" after any action.' },
  'HOME BUILDER': { how: 'Build or connect your own home.', try: 'Menu, then Set up my home.' },
  'BOSS RUSH': { how: 'Clear every Phantom Bench level.', try: 'Menu, then Phantom Bench, then Run the bench.' },
} as const;
export const STAMP_BOOK = Object.keys(STAMP_INFO) as (keyof typeof STAMP_INFO)[];
export type BookStamp = (typeof STAMP_BOOK)[number];
export const STAMP_KIND: Record<BookStamp, StampKind | undefined> = {
  VERIFIED: 'VERIFIED',
  FENCED: 'FENCED',
  UNEXPLAINED: 'UNEXPLAINED',
  UNDONE: 'UNDONE',
  GHOSTBUSTED: undefined,
  'SHOW & TELL': undefined,
  'HOME BUILDER': undefined,
  'BOSS RUSH': undefined,
};

export const RANKS = [
  { name: 'Rookie', at: 0 },
  { name: 'Tracker', at: 150 },
  { name: 'Medium', at: 400 },
  { name: 'Exorcist', at: 700 },
  { name: 'Archivist', at: 1000 },
] as const;

export const rankFor = (xp: number) => {
  const i = RANKS.findLastIndex((r) => xp >= r.at);
  const next = RANKS[i + 1];
  return { index: i, rank: RANKS[i]!, next, into: xp - RANKS[i]!.at, span: next ? next.at - RANKS[i]!.at : 1 };
};

export interface Juice {
  sfx?: Cue;
  haptic?: number;
  mascot?: MascotState;
  confetti?: boolean;
  /** Milliseconds to wait, so the sound lands with the animation. */
  after?: number;
}

const JUICE: Partial<Record<GameEvent, Juice>> = {
  receipt: { sfx: 'print', mascot: 'happy' },
  fenced: { sfx: 'stamp', haptic: 10, after: 500 },
  unexplained: { sfx: 'ghost', mascot: 'unsure' },
  summoned: { sfx: 'ghost', mascot: 'unsure' },
  cycle: { sfx: 'ding', confetti: true, mascot: 'happy' },
  undone: { sfx: 'ding' },
  confirmed: { sfx: 'ding', haptic: 20 },
  shared: { sfx: 'ding' },
  homebuilt: { sfx: 'levelUp', confetti: true, mascot: 'happy' },
};

export const juiceFor = (e: GameEvent): Juice | undefined =>
  JUICE[e] ??
  (e.startsWith('case:') || e === 'boss'
    ? { sfx: 'levelUp', confetti: true, mascot: 'happy' }
    : e.startsWith('bench:')
      ? { sfx: 'ding' }
      : undefined);
