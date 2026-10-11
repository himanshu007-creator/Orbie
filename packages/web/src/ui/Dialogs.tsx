import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} aria-label={title}>
      <button type="button" className="btn quiet close" onClick={() => ref.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

export const Credits = ({ onClose }: { onClose(): void }) => (
  <Sheet title="About Tally" onClose={onClose}>
    <p>
      Tally is the ghost that keeps receipts. Receipts is an MCP server that gives every action an AI home assistant
      takes a receipt, a scope fence, an undo and an honest "why". This page is a simulated assistant, not Alexa+.
    </p>
    <p>
      Receipts was specified as Kiro specs (requirements, design, tasks), tested with property-based tests, and kept
      honest by agent hooks. Thank you, Kiro team.{' '}
      <a href="https://kiro.dev" target="_blank" rel="noreferrer">
        kiro.dev
      </a>{' '}
      ·{' '}
      <a href="https://discord.gg/kirodotdev" target="_blank" rel="noreferrer">
        Discord
      </a>
    </p>
    <p className="dim">
      Visual inspiration:{' '}
      <a href="https://bruno-simon.com" target="_blank" rel="noreferrer">
        Bruno Simon's folio
      </a>
      . The 3D house is built from primitives with React Three Fiber; no assets or code were copied.
    </p>
    <h3>Voice privacy</h3>
    <p className="dim">
      Voice uses your browser's built-in speech recognition. In Chrome and Edge the browser vendor's service transcribes
      the audio; Receipts never receives audio, and no audio or video is stored. Typing works everywhere, including
      Firefox.
    </p>
  </Sheet>
);

const KEYS: [string, string][] = [
  ['/', 'Focus the command box'],
  ['Hold Space', 'Talk (when the box is empty)'],
  ['Enter', 'Send, or confirm a plan'],
  ['U', 'Undo the last action'],
  ['S', 'Share the latest receipt'],
  ['W', 'Ask why about a focused device'],
  ['?', 'This list'],
  ['Esc', 'Close a dialog'],
];

export const Shortcuts = ({ onClose }: { onClose(): void }) => (
  <Sheet title="Shortcuts" onClose={onClose}>
    <dl className="keys">
      {KEYS.map(([k, v]) => (
        <div key={k}>
          <dt>
            <kbd>{k}</kbd>
          </dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  </Sheet>
);
