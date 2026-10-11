import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export interface Option<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

/**
 * A dropdown made of our own parts, so it looks the same everywhere and never opens a system menu.
 * Keyboard: Enter, Space or the arrows open it; arrows move; Enter picks; Escape closes; typing jumps to a match.
 */
export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange(v: T): void;
}) {
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const id = useId();
  const current = options.findIndex((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => {
    if (open) wrap.current?.querySelector('[data-hot=true]')?.scrollIntoView({ block: 'nearest' });
  }, [open, hot]);

  const show = () => (setHot(Math.max(0, current)), setOpen(true));
  const pick = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const move = (to: number) => (
      e.preventDefault(),
      open ? setHot(Math.max(0, Math.min(options.length - 1, to))) : show()
    );
    if (e.key === 'ArrowDown') move(hot + 1);
    else if (e.key === 'ArrowUp') move(hot - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(options.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open ? pick(hot) : show();
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now };
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) open ? setHot(i) : onChange(options[i]!.value);
    }
  };

  return (
    <div className="select" ref={wrap} data-open={open}>
      <button
        ref={button}
        type="button"
        className="select-button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span>{options[current]?.label ?? 'Choose'}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <ul id={`${id}-list`} className="select-list" role="listbox" aria-label={label}>
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={i === current}
              data-hot={i === hot}
              onPointerEnter={() => setHot(i)}
              onPointerDown={(e) => (e.preventDefault(), pick(i))}
            >
              <span>
                {o.label}
                {o.hint && <small>{o.hint}</small>}
              </span>
              {i === current && <Check size={16} aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
