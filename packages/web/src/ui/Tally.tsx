import { useEffect, useRef } from 'react';

export type MascotState = 'idle' | 'listening' | 'thinking' | 'happy' | 'unsure' | 'sleepy';

export function Tally({ state, size = 120 }: { state: MascotState; size?: number }) {
  const ref = useRef<SVGSVGElement>(null);

  // Pupils follow the pointer through two CSS variables; rAF keeps it to one write per frame.
  useEffect(() => {
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const dx = (e.clientX - (box.left + box.width / 2)) / innerWidth;
        const dy = (e.clientY - (box.top + box.height / 2)) / innerHeight;
        ref.current?.style.setProperty('--px', String(Math.max(-1, Math.min(1, dx * 3))));
        ref.current?.style.setProperty('--py', String(Math.max(-1, Math.min(1, dy * 3))));
      });
    };
    addEventListener('pointermove', onMove);
    return () => (removeEventListener('pointermove', onMove), cancelAnimationFrame(frame));
  }, []);

  return (
    <svg
      ref={ref}
      viewBox="-10 -10 140 160"
      width={size}
      height={size * (160 / 140)}
      className="tally"
      data-state={state}
      role="img"
      aria-label={`Orbie the ghost, ${state}`}
    >
      <defs>
        <linearGradient id="tally-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#D9CCFF" />
        </linearGradient>
      </defs>
      {state === 'listening' && (
        <circle className="tally-ring" cx="60" cy="70" r="62" fill="none" stroke="#9B6BFF" strokeWidth="3" />
      )}
      <path
        fill="url(#tally-g)"
        d="M20 60C20 25 40 10 60 10s40 15 40 50v60l-10-8-10 10-10-10-10 10-10-10-10 10-10-10-10 8z"
      />
      <g className="eyes">
        <circle cx="45" cy="58" r="7" fill="#15101F" />
        <circle cx="75" cy="58" r="7" fill="#15101F" />
        {[46, 76].map((cx) => (
          <circle
            key={cx}
            cx={cx}
            cy="56"
            r="2.5"
            fill="#fff"
            style={{ transform: 'translate(calc(var(--px, 0) * 3px), calc(var(--py, 0) * 3px))' }}
          />
        ))}
      </g>
      <path
        d={state === 'unsure' ? 'M52 84q8-5 16 0' : 'M52 80q8 6 16 0'}
        fill="none"
        stroke="#15101F"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {state === 'unsure' && (
        <text x="92" y="14" fontSize="26" fontWeight="700" fill="#C9B4FF" aria-hidden>
          ?
        </text>
      )}
      {state === 'sleepy' && (
        <text x="88" y="18" fontSize="20" fontWeight="700" fill="#C9B4FF" aria-hidden>
          z<tspan fontSize="14">z</tspan>
        </text>
      )}
      {state === 'happy' && (
        <text x="88" y="18" fontSize="22" fill="#FFC857" aria-hidden>
          ✦
        </text>
      )}
    </svg>
  );
}
