import { useEffect, useRef, useState } from 'react';
import { hasWebGL2, useScene } from '../scene/store.ts';
import { Tally } from '../ui/Tally.tsx';
import type { RouteName } from './route.ts';

const LINES: Record<RouteName, string> = {
  landing: 'Lighting the lanterns…',
  app: 'Waking the ghosts…',
  setup: 'Measuring the rooms…',
};
const FIRST_MS = 1300;
/** The longest the first cover waits for the 3D scene before showing the page anyway. */
const WAIT_MS = 14_000;
const NEXT_MS = 850;

const Bat = ({ delay, top }: { delay: number; top: number }) => (
  <svg className="bat" viewBox="0 0 48 24" style={{ animationDelay: `${delay}s`, top: `${top}%` }} aria-hidden>
    <path d="M24 12c-3-6-8-9-14-8 3 2 4 5 4 8-3-1-6-1-10 1 5 0 7 3 8 6 2-3 4-4 6-4l3 5 3-5c2 0 4 1 6 4 1-3 3-6 8-6-4-2-7-2-10-1 0-3 1-6 4-8-6-1-11 2-14 8z" />
  </svg>
);

function Pumpkin() {
  return (
    <svg className="pumpkin" viewBox="0 0 160 140" aria-hidden>
      <defs>
        <radialGradient id="pk" cx="50%" cy="40%" r="65%">
          <stop offset="0" stopColor="#ffb24d" />
          <stop offset="1" stopColor="#e2620f" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="132" rx="52" ry="6" fill="#000" opacity=".35" />
      <path d="M74 22c0-10 4-16 12-18-1 7 0 12 6 14l-6 6z" fill="#4c8a3c" />
      <ellipse cx="40" cy="78" rx="34" ry="46" fill="url(#pk)" />
      <ellipse cx="120" cy="78" rx="34" ry="46" fill="url(#pk)" />
      <ellipse cx="80" cy="78" rx="38" ry="50" fill="url(#pk)" />
      <path
        d="M80 28c-8 20-8 80 0 100M58 34c-14 22-14 70-2 92M102 34c14 22 14 70 2 92"
        stroke="#b44a08"
        strokeWidth="3"
        fill="none"
        opacity=".55"
      />
      <g className="carve">
        <path d="M54 68l14-14 10 16z M106 68L92 54 82 70z" />
        <path d="M52 92c10 18 46 18 56 0l-8 4-6-8-6 8-6-8-6 8-6-8-6 8z" />
      </g>
    </svg>
  );
}

/**
 * A short Spooktoberfest cover that slides over every page change, so route switches never flash a half-built page.
 * With Calm or reduced motion it is only a quick fade.
 */
export function Splash({ route }: { route: RouteName }) {
  const [open, setOpen] = useState(true);
  const [minDone, setMinDone] = useState(false);
  const [giveUp, setGiveUp] = useState(false);
  const loading = useRef(true);
  const rendered = useScene((s) => s.rendered);
  // Calm mode and browsers without WebGL never draw the scene, so they are not held up for it.
  // Probed once: every probe opens a WebGL context, and browsers keep only a handful alive.
  const [sceneWanted] = useState(() => !document.documentElement.dataset.calm && hasWebGL2());

  // The first cover stays until the house has drawn, so nobody waits in front of an empty page.
  useEffect(() => {
    const min = setTimeout(() => setMinDone(true), FIRST_MS);
    const max = setTimeout(() => setGiveUp(true), WAIT_MS);
    return () => (clearTimeout(min), clearTimeout(max));
  }, []);
  useEffect(() => {
    if (loading.current && minDone && (rendered || giveUp || !sceneWanted)) {
      loading.current = false;
      setOpen(false);
    }
  }, [minDone, rendered, giveUp, sceneWanted]);

  // Every later change of route gets a short cover of its own.
  const previous = useRef(route);
  useEffect(() => {
    if (previous.current === route) return;
    previous.current = route;
    if (loading.current) return;
    setOpen(true);
    const t = setTimeout(() => setOpen(false), NEXT_MS);
    return () => clearTimeout(t);
  }, [route]);

  return (
    <div className="splash" data-open={open} aria-hidden>
      <div className="embers">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 7.3) % 100}%`, animationDelay: `${(i % 7) * 0.35}s` }} />
        ))}
      </div>
      <Bat delay={0} top={18} />
      <Bat delay={0.5} top={30} />
      <Bat delay={1} top={12} />
      <div className="stage">
        <Pumpkin />
        <div className="boo">
          <Tally state="happy" size={74} />
        </div>
        <p className="mono">{LINES[route]}</p>
      </div>
    </div>
  );
}
