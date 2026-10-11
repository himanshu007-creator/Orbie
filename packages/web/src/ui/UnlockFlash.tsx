import { Sparkles, Star } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { Unlocked } from '../game/profile.ts';

const SHOW_MS = 2800;
const GOLD = ['#ffc857', '#fff3c4', '#ff8a2b', '#c9b4ff', '#9b6bff'];

/**
 * An achievement lands: the screen flashes, a stamp card slams down, and glitter falls. One at a time, so a burst of
 * unlocks plays as a short parade. Calm mode keeps the card and drops the flash and the glitter.
 */
export function UnlockFlash({
  item,
  calm,
  onDone,
}: {
  item?: Unlocked & { id: number };
  calm: boolean;
  onDone(): void;
}) {
  const glitter = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(onDone, SHOW_MS);
    if (!calm)
      void import('canvas-confetti').then(({ default: base }) => {
        const canvas = glitter.current;
        if (!canvas) return;
        // A worker draws the glitter off the main thread, so the page never stutters while it falls.
        const confetti = base.create(canvas, { resize: true, useWorker: true });
        const spray = (x: number, angle: number) =>
          confetti({
            particleCount: 28,
            angle,
            spread: 62,
            startVelocity: 46,
            origin: { x, y: 0.62 },
            colors: GOLD,
            shapes: ['star', 'circle'],
            scalar: 1.1,
            ticks: 160,
          });
        spray(0.15, 60);
        spray(0.85, 120);
        setTimeout(
          () =>
            confetti({
              particleCount: 40,
              spread: 140,
              startVelocity: 18,
              gravity: 0.5,
              origin: { x: 0.5, y: 0.25 },
              colors: GOLD,
              shapes: ['star'],
              scalar: 0.9,
              ticks: 240,
            }),
          260,
        );
      });
    return () => clearTimeout(t);
  }, [item, calm, onDone]);

  if (!item) return null;
  return (
    <div className="unlock" key={item.id} data-calm={calm} onClick={onDone} role="status" aria-live="assertive">
      {!calm && <i className="flash" aria-hidden />}
      {!calm && <canvas ref={glitter} className="glitter" aria-hidden />}
      <div className="unlock-card">
        <span className="rays" aria-hidden />
        <small>
          <Star size={14} aria-hidden /> Achievement unlocked
        </small>
        <h2>{item.label}</h2>
        {item.stamp && <b className="stamp-big">{item.stamp}</b>}
        {item.xp > 0 && (
          <span className="xp-chip">
            <Sparkles size={14} aria-hidden /> +{item.xp} XP
          </span>
        )}
        <em>Click anywhere to continue</em>
      </div>
    </div>
  );
}
