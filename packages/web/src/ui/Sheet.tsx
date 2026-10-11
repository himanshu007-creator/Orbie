import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** A modal sheet: native <dialog> for focus trapping and Escape, plus click-outside to close and a gentle entrance. */
export function Sheet({
  title,
  onClose,
  wide,
  children,
  lead,
}: {
  title: string;
  onClose(): void;
  wide?: boolean;
  children: ReactNode;
  /** Something small and friendly beside the title. */
  lead?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'sheet wide' : 'sheet'}
      onClose={onClose}
      aria-label={title}
      onPointerDown={(e) => e.target === ref.current && ref.current.close()}
    >
      <button type="button" className="btn quiet close" onClick={() => ref.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <header className="sheet-head">
        {lead}
        <h2>{title}</h2>
      </header>
      {children}
    </dialog>
  );
}
