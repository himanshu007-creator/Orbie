import { CASES } from '../game/tables.ts';
import type { Profile } from '../game/profile.ts';

const R = 16;
const C = 2 * Math.PI * R;

export function CaseCard({ cases, onHint }: { cases: Profile['cases']; onHint(text: string): void }) {
  const index = CASES.findIndex((c) => (cases[c.id] ?? 0) < c.steps.length);
  const current = CASES[index];
  if (!current)
    return (
      <section className="case done" aria-label="Cases">
        <b>All four cases cleared.</b> <span className="dim">You can still play freely; the bench has more.</span>
      </section>
    );
  const done = cases[current.id] ?? 0;
  const step = current.steps[done]!;
  const chip = 'chip' in step ? step.chip : undefined;
  return (
    <section className="case" aria-label={`Case ${index + 1}: ${current.title}`}>
      <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden>
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle
          cx="20"
          cy="20"
          r={R}
          fill="none"
          stroke="var(--mint)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - done / current.steps.length)}
          transform="rotate(-90 20 20)"
        />
      </svg>
      <div>
        <small className="dim">
          CASE 0{index + 1} · step {done + 1} of {current.steps.length}
        </small>
        <h3>{current.title}</h3>
        <p>{step.hint}</p>
      </div>
      {chip && (
        <button type="button" className="chip" onClick={() => onHint(chip)}>
          Try: {chip}
        </button>
      )}
    </section>
  );
}
