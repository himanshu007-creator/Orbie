import { useRef, type KeyboardEvent } from 'react';

const HOLD_MS = 700;

// No React re-render per frame: the loop writes a CSS variable that drives the conic-gradient ring.
export function HoldToConfirm({ label, onConfirm }: { label: string; onConfirm(): void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const raf = useRef(0);

  const stop = () => {
    cancelAnimationFrame(raf.current);
    ref.current?.style.setProperty('--p', '0');
  };
  const start = () => {
    const t0 = performance.now();
    const loop = (t: number) => {
      const p = Math.min((t - t0) / HOLD_MS, 1);
      ref.current?.style.setProperty('--p', String(p));
      if (p < 1) raf.current = requestAnimationFrame(loop);
      else {
        navigator.vibrate?.(20);
        onConfirm();
      }
    };
    raf.current = requestAnimationFrame(loop);
  };
  // Keyboard users cannot "hold", so Enter confirms at once.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') onConfirm();
  };

  return (
    <button
      ref={ref}
      type="button"
      className="hold"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={onKey}
    >
      <span className="hold-ring" aria-hidden />
      <span>{label}</span>
      <span className="hold-hint">hold · or press Enter</span>
    </button>
  );
}
