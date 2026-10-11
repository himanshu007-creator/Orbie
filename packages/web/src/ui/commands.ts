import type { LucideIcon } from 'lucide-react';
import {
  BookMarked,
  FlaskConical,
  Ghost,
  Lightbulb,
  Mic,
  Moon,
  Power,
  ScrollText,
  Share2,
  Trophy,
  Undo2,
  Volume2,
  Wrench,
  CircleHelp,
  Compass,
  MessageCircleQuestion,
} from 'lucide-react';

export type Sheet = 'playground' | 'stamps' | 'bench' | 'keys' | 'credits' | 'tape' | 'tour';
export type Action =
  | { kind: 'say'; say: string }
  | { kind: 'open'; what: Sheet }
  | { kind: 'toggle'; what: 'sound' | 'calm' | 'speak' }
  | { kind: 'go'; to: '#/setup' };

export interface Command {
  name: string;
  hint: string;
  icon: LucideIcon;
  action: Action;
}

/** What "/" offers: things to say, panels to open, and switches. The same words work typed without the slash. */
export const COMMANDS: Command[] = [
  {
    name: 'lights off',
    hint: 'Turn the lights off. Protected devices stay on.',
    icon: Lightbulb,
    action: { kind: 'say', say: 'lights off' },
  },
  {
    name: 'everything off',
    hint: 'A big request: see what gets fenced.',
    icon: Power,
    action: { kind: 'say', say: 'turn everything off' },
  },
  {
    name: 'undo',
    hint: 'Put back what the last action changed.',
    icon: Undo2,
    action: { kind: 'say', say: 'undo that' },
  },
  {
    name: 'why',
    hint: 'Ask what really caused the last change.',
    icon: MessageCircleQuestion,
    action: { kind: 'say', say: 'why did that change?' },
  },
  {
    name: 'ghosts',
    hint: 'Scan for things that switch by themselves.',
    icon: Ghost,
    action: { kind: 'say', say: 'any ghosts?' },
  },
  {
    name: 'share',
    hint: 'Make a redacted copy of the latest receipt.',
    icon: Share2,
    action: { kind: 'say', say: 'share that' },
  },
  { name: 'tape', hint: 'Open the receipt tape.', icon: ScrollText, action: { kind: 'open', what: 'tape' } },
  {
    name: 'stamps',
    hint: 'Your stamp book and what is still locked.',
    icon: BookMarked,
    action: { kind: 'open', what: 'stamps' },
  },
  {
    name: 'bench',
    hint: 'Replay nine real failures, with and without Orbie.',
    icon: Trophy,
    action: { kind: 'open', what: 'bench' },
  },
  {
    name: 'playground',
    hint: 'Make strange things happen in the house.',
    icon: FlaskConical,
    action: { kind: 'open', what: 'playground' },
  },
  { name: 'setup', hint: 'Build or connect your own home.', icon: Wrench, action: { kind: 'go', to: '#/setup' } },
  {
    name: 'sound',
    hint: 'Mute or unmute the music and sounds.',
    icon: Volume2,
    action: { kind: 'toggle', what: 'sound' },
  },
  { name: 'voice', hint: 'Turn spoken replies on or off.', icon: Mic, action: { kind: 'toggle', what: 'speak' } },
  { name: 'calm', hint: 'Less motion, no sound, no confetti.', icon: Moon, action: { kind: 'toggle', what: 'calm' } },
  {
    name: 'tour',
    hint: 'A 30-second walk around the controls.',
    icon: Compass,
    action: { kind: 'open', what: 'tour' },
  },
  { name: 'help', hint: 'Keyboard shortcuts.', icon: CircleHelp, action: { kind: 'open', what: 'keys' } },
];

/** Matches the typed word anywhere in the name, with names that start with it first. */
export const filterCommands = (typed: string) => {
  const q = typed.replace(/^\//, '').trim().toLowerCase();
  if (!q) return COMMANDS;
  const starts = COMMANDS.filter((c) => c.name.startsWith(q));
  return [
    ...starts,
    ...COMMANDS.filter((c) => !c.name.startsWith(q) && (c.name.includes(q) || c.hint.toLowerCase().includes(q))),
  ];
};
