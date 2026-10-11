import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ChaosName } from '@receipts/core';
import { Chaos } from '../ui/Chaos.tsx';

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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="Playground">
      <button type="button" className="btn quiet close" onClick={() => dialog.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>Playground</h2>
      <p className="dim">Make things happen in the house so Receipts has something to explain.</p>
      <Chaos onRun={(n) => (onRun(n), dialog.current?.close())} busy={busy} ai={ai} highlight={highlight} />
    </dialog>
  );
}
