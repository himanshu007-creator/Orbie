import { Zap } from 'lucide-react';
import { energy } from '../ai/energy.ts';
import { useStore } from '../state/store.ts';

// Spirit energy is the free tier's tokens per minute, made visible. Low energy means rules-only until it refills.
export function EnergyMeter() {
  const remaining = useStore(energy, (s) => s.remaining);
  const limit = useStore(energy, (s) => s.limit);
  const share = Math.max(0, Math.min(1, remaining / limit));
  return (
    <div
      className="energy"
      data-low={share < 0.15}
      title={`Spirit energy: about ${Math.max(0, remaining)} of ${limit} AI tokens left this minute. Typed commands that match a rule cost nothing.`}
    >
      <Zap size={14} aria-hidden />
      <small>AI energy</small>
      <span
        className="rank-bar"
        role="progressbar"
        aria-label="Spirit energy"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
      >
        <span style={{ transform: `scaleX(${share})` }} />
      </span>
      <small className="mono">{Math.round(share * 100)}%</small>
    </div>
  );
}
