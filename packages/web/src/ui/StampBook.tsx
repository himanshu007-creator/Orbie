import { Lock, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { STAMP_BOOK } from '../game/tables.ts';

export function StampBook({ stamps, onClose }: { stamps: string[]; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-label="Stamp Book">
      <button type="button" className="btn quiet close" onClick={() => dialog.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>Stamp Book</h2>
      <p className="dim">
        {stamps.length} of {STAMP_BOOK.length} collected. Stamps come from understanding what your assistant did, not
        from doing more of it.
      </p>
      <ul className="book">
        {STAMP_BOOK.map((s) => {
          const have = stamps.includes(s);
          return (
            <li key={s} data-have={have} aria-label={`${s}: ${have ? 'collected' : 'locked'}`}>
              {have ? (
                <span className="stamp-big">{s}</span>
              ) : (
                <>
                  <Lock size={16} aria-hidden />
                  <span>locked</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
