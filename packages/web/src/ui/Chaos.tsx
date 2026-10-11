import { Ghost, Hand, Repeat, RotateCcw, Zap } from 'lucide-react';
import type { ChaosName } from '@receipts/core';

const BUTTONS: { name: ChaosName; label: string; Icon: typeof Ghost }[] = [
  { name: 'hourly_phantom', label: 'Summon a ghost', Icon: Ghost },
  { name: 'automation', label: 'Run an automation', Icon: Zap },
  { name: 'manual', label: 'Flip a switch by hand', Icon: Hand },
  { name: 'duplicate', label: 'Repeat a command ×3', Icon: Repeat },
  { name: 'reset', label: 'Reset devices', Icon: RotateCcw },
];

export function Chaos({
  onRun,
  busy,
  ai,
  highlight = false,
}: {
  onRun(name: ChaosName): void;
  busy: boolean;
  ai: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="chaos" role="group" aria-label="Chaos controls">
      {BUTTONS.map(({ name, label, Icon }) => (
        <button
          key={name}
          type="button"
          className={`btn quiet ${highlight && name === 'hourly_phantom' ? 'pulse' : ''}`}
          disabled={busy}
          onClick={() => onRun(name)}
        >
          <Icon size={16} aria-hidden /> {ai && name === 'hourly_phantom' ? `✨ ${label}` : label}
        </button>
      ))}
    </div>
  );
}
