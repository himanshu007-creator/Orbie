import { Code, Volume2, VolumeX } from 'lucide-react';
import { sound, toggleMuted } from '../ui/sfx.ts';
import { useStore } from '../state/store.ts';
import { Tally } from '../ui/Tally.tsx';
import { tracked } from './links.ts';
import { go } from './route.ts';

export const SECTIONS = [
  { id: 'hero', label: 'Home' },
  { id: 'why', label: 'Why' },
  { id: 'problem', label: 'Problem' },
  { id: 'how', label: 'How' },
  { id: 'proof', label: 'Proof' },
  { id: 'anything', label: 'Connect' },
  { id: 'docs', label: 'Docs' },
  { id: 'home', label: 'Your home' },
] as const;

const REPO = import.meta.env.VITE_REPO_URL;

/** The jump in progress, so a page that is rebuilt halfway through can carry on to the same place. */
export let inFlight: { id: string; until: number } | undefined;
const FLIGHT_MS = 1600;

export const jump = (id: string, smooth = true) => {
  inFlight = { id, until: Date.now() + FLIGHT_MS };
  document.getElementById(id)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
};

/** The landing page's bar: where you are, where you can go, the sound switch, and a way in. */
export function LandingNav({ active }: { active: string }) {
  const { muted, blocked } = useStore(sound, (s) => s);
  return (
    <header className="lnav">
      <button type="button" className="lnav-brand" onClick={() => jump('hero')} aria-label="Orbie, back to the top">
        <Tally state="idle" size={32} />
        <b>Orbie</b>
      </button>
      <nav aria-label="Sections">
        <ul>
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={s.id === active ? 'true' : undefined}
                onClick={(e) => (e.preventDefault(), jump(s.id))}
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <span className="spacer" />
      {REPO && (
        <a
          className="soft icon"
          href={tracked(REPO, 'nav-github')}
          target="_blank"
          rel="noreferrer"
          aria-label="Source on GitHub"
        >
          <Code size={18} aria-hidden />
        </a>
      )}
      <button
        type="button"
        className="soft icon sound"
        data-hint={blocked && !muted}
        aria-pressed={!muted}
        aria-label={muted ? 'Turn the music on' : 'Mute the music'}
        title={muted ? 'Music is off' : blocked ? 'Click anywhere to start the music' : 'Mute the music'}
        onClick={toggleMuted}
      >
        {muted ? <VolumeX size={18} aria-hidden /> : <Volume2 size={18} aria-hidden />}
      </button>
      <button type="button" className="btn" onClick={() => go('#/app')}>
        Try the demo
      </button>
    </header>
  );
}
