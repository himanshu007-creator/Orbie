import { useEffect, useLayoutEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { kv } from '../client/idb.ts';
import { sfx } from '../ui/sfx.ts';

interface Step {
  /** CSS selector of what to light up; none means a card in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    title: 'Welcome to a practice smart home',
    body: 'Orbie, the ghost, keeps a receipt for everything that happens in this house. Nothing here is real, so poke around.',
  },
  {
    target: '.dock',
    title: 'Say it or type it',
    body: 'Try "lights off". Press / to see every command, or hold Space to talk.',
  },
  {
    target: '.scene3d',
    title: 'Click a device, visit a room',
    body: 'Click any bulb or plug to control it. ← and → walk through the rooms, 0 shows the whole house.',
  },
  {
    target: '.quest',
    title: 'Cases teach the tricks',
    body: 'Each case is a short mission with hints. Finish them to earn stamps.',
  },
  {
    target: '.avatar',
    title: 'Your rank and the ghost meter',
    body: 'Receipts, undos and discoveries earn XP. The meter shows how much has happened that nobody can explain.',
  },
  {
    target: 'button[aria-label="Menu"]',
    title: 'Everything else is in the menu',
    body: 'Set up your own home, replay the bench, change the sound. You can retake this tour any time.',
  },
];

const KEY = 'tour.v1';
export const tourDone = () => kv.get<boolean>(KEY) === true;

const rectOf = (selector?: string) => {
  const r = selector ? document.querySelector(selector)?.getBoundingClientRect() : undefined;
  return r && r.width > 0 ? r : undefined;
};

/** A short spotlight tour of the real controls. Arrow keys or Enter move on, Escape skips; finishing is remembered. */
export function Tour({ onClose }: { onClose(): void }) {
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect>();
  const step = STEPS[at]!;
  const last = at === STEPS.length - 1;

  const finish = () => {
    kv.set(KEY, true);
    onClose();
  };
  const go = (to: number) => {
    sfx.tap();
    to >= STEPS.length ? finish() : setAt(Math.max(0, to));
  };

  useLayoutEffect(() => {
    const place = () => setBox(rectOf(step.target));
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [step]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  });

  // The card sits beside what it describes, on whichever side has room.
  const style: React.CSSProperties = box
    ? box.top > innerHeight / 2
      ? {
          bottom: innerHeight - box.top + 14,
          left: Math.max(16, Math.min(innerWidth - 360, box.left + box.width / 2 - 170)),
        }
      : { top: box.bottom + 14, left: Math.max(16, Math.min(innerWidth - 360, box.left + box.width / 2 - 170)) }
    : { top: '50%', left: '50%', translate: '-50% -50%' };
  // The 3D canvas fills the screen; lighting it up would hide nothing, so it only gets the card.
  const lit = box && step.target !== '.scene3d' ? box : undefined;

  return (
    <div className="tour" role="dialog" aria-label="Quick tour">
      {lit ? (
        <i
          className="spot"
          style={{ top: lit.top - 6, left: lit.left - 6, width: lit.width + 12, height: lit.height + 12 }}
          aria-hidden
        />
      ) : (
        <i className="dim-all" aria-hidden />
      )}
      <div className="tour-card" style={style} key={at}>
        <small>
          {at + 1} of {STEPS.length}
        </small>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-actions">
          <button type="button" className="soft" onClick={finish}>
            {last ? 'Close' : 'Skip tour'}
          </button>
          <span className="spacer" />
          {at > 0 && (
            <button type="button" className="soft icon" onClick={() => go(at - 1)} aria-label="Previous step">
              <ChevronLeft size={16} aria-hidden />
            </button>
          )}
          <button type="button" className="btn" onClick={() => go(at + 1)} autoFocus>
            {last ? 'Start exploring' : 'Next'} <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
