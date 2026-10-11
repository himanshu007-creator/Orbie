import {
  BookMarked,
  Box,
  CircleHelp,
  Compass,
  Ellipsis,
  FlaskConical,
  Home,
  Info,
  Mic,
  Map as MapIcon,
  Moon,
  ScrollText,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { Receipt } from '@receipts/core';
import { CASES, RANKS, rankFor } from '../game/tables.ts';
import type { Profile } from '../game/profile.ts';
import { go } from '../shell/route.ts';
import { EnergyMeter } from '../ui/EnergyMeter.tsx';
import { Tally, type MascotState } from '../ui/Tally.tsx';
import { Pop, usePop } from './Pop.tsx';

const Meter = lazy(() => import('../ui/Meter.tsx'));

const RING = 2 * Math.PI * 21;

interface Props {
  xp: number;
  cases: Profile['cases'];
  tape: Receipt[];
  mascot: MascotState;
  ghosts: boolean;
  ai: boolean;
  muted: boolean;
  speak: boolean;
  calm: boolean;
  view: '3d' | '2d';
  onFill(text: string): void;
  onOpen(what: 'playground' | 'stamps' | 'bench' | 'keys' | 'credits' | 'tape' | 'tour'): void;
  onToggle(what: 'sound' | 'speak' | 'calm' | 'view'): void;
}

/** Orbie with an XP ring around her; a rose dot says ghosts exist. Click for rank and the ghost gauge. */
function Avatar({
  xp,
  mascot,
  ghosts,
  ai,
  tape,
  onOpen,
}: Pick<Props, 'xp' | 'mascot' | 'ghosts' | 'ai' | 'tape' | 'onOpen'>) {
  const pop = usePop();
  const { rank, next, into, span } = rankFor(xp);
  return (
    <div className="pop-wrap" ref={pop.wrap}>
      <button
        type="button"
        className="avatar"
        data-hud
        data-trigger
        aria-expanded={pop.open}
        aria-label={`Orbie, rank ${rank.name}. Open profile`}
        onClick={pop.toggle}
      >
        <svg viewBox="0 0 48 48" className="ring" aria-hidden>
          <circle cx="24" cy="24" r="21" />
          <circle
            cx="24"
            cy="24"
            r="21"
            className="fill"
            strokeDasharray={RING}
            strokeDashoffset={RING * (1 - (next ? into / span : 1))}
          />
        </svg>
        <Tally state={mascot} size={34} />
        {ghosts && <span className="dot" aria-label="Unexplained changes exist" />}
      </button>
      {pop.open && (
        <Pop label="Profile">
          <div className="profile-head">
            <Tally state={mascot} size={52} />
            <div>
              <small className="dim">Your rank</small>
              <h2>{rank.name}</h2>
            </div>
            <b className="mono xp">{xp} XP</b>
          </div>
          <div className="ladder" role="img" aria-label={`Rank ladder, you are ${rank.name}`}>
            {RANKS.map((r) => (
              <span
                key={r.name}
                data-done={xp >= r.at}
                data-now={r.name === rank.name}
                title={`${r.name}, ${r.at} XP`}
              />
            ))}
          </div>
          <div className="rankbar" aria-hidden>
            <span style={{ width: `${next ? (into / span) * 100 : 100}%` }} />
          </div>
          <p className="dim">
            {next
              ? `${next.at - xp} XP to ${next.name}. Every receipt, undo and discovery counts.`
              : 'Top rank. Archivist of ghosts.'}
          </p>
          {ai && <EnergyMeter />}
          <Suspense>
            <Meter tape={tape} />
          </Suspense>
          <button type="button" className="soft" onClick={() => (pop.close(), onOpen('stamps'))}>
            <BookMarked size={16} aria-hidden /> Stamp Book
          </button>
        </Pop>
      )}
    </div>
  );
}

/** The current case as a pill; it pulses when a step completes. Details live in its popover. */
function Quest({ cases, onFill, onOpen }: Pick<Props, 'cases' | 'onFill' | 'onOpen'>) {
  const pop = usePop();
  const index = CASES.findIndex((c) => (cases[c.id] ?? 0) < c.steps.length);
  const current = CASES[index];
  const done = current ? (cases[current.id] ?? 0) : 0;
  if (!current)
    return (
      <span className="soft quest" data-hud>
        Cases ✓
      </span>
    );
  const step = current.steps[done]!;
  const chip = 'chip' in step ? step.chip : undefined;
  return (
    <div className="pop-wrap" ref={pop.wrap}>
      <button
        key={`${index}-${done}`}
        type="button"
        className="soft quest pulse"
        data-hud
        data-trigger
        aria-expanded={pop.open}
        onClick={pop.toggle}
      >
        Case 0{index + 1} ▸
      </button>
      {pop.open && (
        <Pop label={`Case ${index + 1}: ${current.title}`} align="right">
          <small className="dim">
            Step {done + 1} of {current.steps.length}
          </small>
          <h2>{current.title}</h2>
          <p>{step.hint}</p>
          {chip ? (
            <button type="button" className="soft" onClick={() => (pop.close(), onFill(chip))}>
              Try: {chip}
            </button>
          ) : step.on === 'summoned' ? (
            <button type="button" className="soft" onClick={() => (pop.close(), onOpen('playground'))}>
              <FlaskConical size={16} aria-hidden /> Open the playground
            </button>
          ) : null}
        </Pop>
      )}
    </div>
  );
}

interface Item {
  id: string;
  label: (p: Props) => string;
  icon: (p: Props) => ReactNode;
  run: (p: Props) => void;
}
const ITEMS: Item[] = [
  {
    id: 'sound',
    label: (p) => (p.muted ? 'Sound off' : 'Sound on'),
    icon: (p) => (p.muted ? <VolumeX size={16} /> : <Volume2 size={16} />),
    run: (p) => p.onToggle('sound'),
  },
  {
    id: 'speak',
    label: (p) => (p.speak ? 'Replies read aloud: on' : 'Replies read aloud: off'),
    icon: () => <Mic size={16} />,
    run: (p) => p.onToggle('speak'),
  },
  {
    id: 'view',
    label: (p) => (p.view === '3d' ? 'Switch to 2D plan' : 'Switch to 3D house'),
    icon: (p) => (p.view === '3d' ? <MapIcon size={16} /> : <Box size={16} />),
    run: (p) => p.onToggle('view'),
  },
  {
    id: 'calm',
    label: (p) => (p.calm ? 'Calm mode on' : 'Calm mode off'),
    icon: () => <Moon size={16} />,
    run: (p) => p.onToggle('calm'),
  },
  {
    id: 'playground',
    label: () => 'Playground',
    icon: () => <FlaskConical size={16} />,
    run: (p) => p.onOpen('playground'),
  },
  { id: 'tape', label: () => 'Receipt tape', icon: () => <ScrollText size={16} />, run: (p) => p.onOpen('tape') },
  { id: 'stamps', label: () => 'Stamp Book', icon: () => <BookMarked size={16} />, run: (p) => p.onOpen('stamps') },
  { id: 'bench', label: () => 'Phantom Bench', icon: () => <Trophy size={16} />, run: (p) => p.onOpen('bench') },
  { id: 'setup', label: () => 'Set up my home', icon: () => <Wrench size={16} />, run: () => go('#/setup') },
  { id: 'landing', label: () => 'About Orbie', icon: () => <Home size={16} />, run: () => go('#/') },
  { id: 'tour', label: () => 'Take the tour', icon: () => <Compass size={16} />, run: (p) => p.onOpen('tour') },
  { id: 'keys', label: () => 'Shortcuts', icon: () => <CircleHelp size={16} />, run: (p) => p.onOpen('keys') },
  { id: 'credits', label: () => 'Credits', icon: () => <Info size={16} />, run: (p) => p.onOpen('credits') },
];

function Menu(p: Props) {
  const pop = usePop();
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pop.open) list.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
  }, [pop.open]);
  // Arrow keys move through the items, so the whole menu is reachable without a pointer.
  const onKey = (e: KeyboardEvent) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') items[(at + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(at - 1 + items.length) % items.length]?.focus();
    else return;
    e.preventDefault();
  };
  return (
    <div className="pop-wrap" ref={pop.wrap}>
      <button
        type="button"
        className="soft icon"
        data-hud
        data-trigger
        aria-haspopup="menu"
        aria-expanded={pop.open}
        aria-label="Menu"
        onClick={pop.toggle}
      >
        <Ellipsis size={20} aria-hidden />
      </button>
      {pop.open && (
        <Pop label="Menu" align="right">
          <div className="menu" role="menu" ref={list} onKeyDown={onKey}>
            {ITEMS.map((item) => (
              <button key={item.id} type="button" role="menuitem" onClick={() => (pop.close(), item.run(p))}>
                {item.icon(p)} {item.label(p)}
              </button>
            ))}
          </div>
        </Pop>
      )}
    </div>
  );
}

export function TopBar(p: Props) {
  return (
    <header className="topbar">
      <Avatar {...p} />
      <div className="brand" data-hud>
        <h1>Orbie</h1>
        <span className="soft pill" title="Simulated Alexa+-style assistant. MCP over Streamable HTTP.">
          <Sparkles size={14} aria-hidden /> Simulated
        </span>
      </div>
      <span className="spacer" />
      <Quest {...p} />
      <button
        type="button"
        className="soft icon"
        data-hud
        aria-pressed={!p.muted}
        aria-label={p.muted ? 'Turn the music and sounds on' : 'Mute the music and sounds'}
        title={p.muted ? 'Sound is off' : 'Mute music and sounds'}
        onClick={() => p.onToggle('sound')}
      >
        {p.muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
      </button>
      <Menu {...p} />
    </header>
  );
}
