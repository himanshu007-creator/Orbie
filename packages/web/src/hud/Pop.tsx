import { useEffect, useRef, useState, type ReactNode } from 'react';

/** A small popover: closes on Escape (returning focus to its trigger) and on any press outside. */
export function usePop() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      wrap.current?.querySelector<HTMLElement>('[data-trigger]')?.focus();
    };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc);
    return () => {
      removeEventListener('pointerdown', away);
      removeEventListener('keydown', esc);
    };
  }, [open]);
  return { open, wrap, toggle: () => setOpen((o) => !o), close: () => setOpen(false) };
}

export function Pop({
  label,
  align = 'left',
  children,
}: {
  label: string;
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  return (
    <div className="pop" data-align={align} role="dialog" aria-label={label}>
      {children}
    </div>
  );
}
