import type { ChaosName } from '@receipts/core';
import { Chaos } from '../ui/Chaos.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { Tally } from '../ui/Tally.tsx';

// The poke buttons are tools for demos and tests, so they live in a sheet instead of on the main screen.
export function Playground({
  onRun,
  onClose,
  busy,
  ai,
  highlight,
}: {
  onRun(name: ChaosName): void;
  onClose(): void;
  busy: boolean;
  ai: boolean;
  highlight: boolean;
}) {
  return (
    <Sheet title="Playground" onClose={onClose} lead={<Tally state="happy" size={44} />}>
      <p className="dim">Make things happen in the house so Orbie has something to explain.</p>
      <Chaos
        onRun={(n) => {
          onRun(n);
          onClose();
        }}
        busy={busy}
        ai={ai}
        highlight={highlight}
      />
    </Sheet>
  );
}
