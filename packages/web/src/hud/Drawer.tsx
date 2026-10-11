import { Ghost, Receipt as ReceiptIcon, ScrollText } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Receipt } from '@receipts/core';
import type { ToolOut } from '@receipts/core';
import { scene } from '../scene/store.ts';
import { ReceiptCard } from '../ui/Receipt.tsx';
import { ChainBadge, TimelineList } from '../ui/Timeline.tsx';

const SwipeReceipt = lazy(() => import('../ui/SwipeReceipt.tsx'));
const Meter = lazy(() => import('../ui/Meter.tsx'));

export type DrawerView = 'receipt' | 'ghosts' | 'tape';
const COLLAPSE_MS = 8000;

interface Props {
  tape: Receipt[];
  freshId?: string;
  chain?: ToolOut<'receipts_timeline'>['chain'];
  ghostNames: { id: string; name: string }[];
  /** Bumped by the shell when something wants the drawer: which view to show. */
  request?: { view: DrawerView; n: number };
  onUndo(): void;
  onShare(): void;
  onWhy(name: string): void;
}

// Slides in when something is worth reading, folds to a small "Tape" tab after a few seconds, and tells the camera
// whether to leave room for it, so the house is never hidden behind it.
export function Drawer({ tape, freshId, chain, ghostNames, request, onUndo, onShare, onWhy }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<DrawerView>('receipt');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hovering = useRef(false);
  /** The Tape tab only appears once the drawer has had something to show this visit. */
  const [seen, setSeen] = useState(false);

  const arm = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => !hovering.current && setOpen(false), COLLAPSE_MS);
  };
  const show = (v: DrawerView) => {
    setView(v);
    setOpen(true);
    setSeen(true);
    arm();
  };

  useEffect(() => {
    if (request) show(request.view);
  }, [request?.n]);
  useEffect(() => {
    if (freshId) show('receipt');
  }, [freshId]);
  useEffect(() => scene.set({ drawer: open }), [open]);
  useEffect(() => () => scene.set({ drawer: false }), []);

  const latest = tape.at(-1);
  if (!tape.length || (!open && !seen)) return null;
  if (!open)
    return (
      <button
        type="button"
        className="tape-tab soft"
        data-hud
        onClick={() => show('tape')}
        aria-label={`Open the receipt tape, ${tape.length} receipts`}
      >
        <ScrollText size={16} aria-hidden /> Tape <b>{tape.length}</b>
      </button>
    );

  const tabs: [DrawerView, string, typeof Ghost][] = [
    ['receipt', 'Receipt', ReceiptIcon],
    ['ghosts', 'Ghosts', Ghost],
    ['tape', 'Tape', ScrollText],
  ];
  return (
    <aside
      className="drawer"
      data-hud
      aria-label="Receipts"
      onPointerEnter={() => (hovering.current = true)}
      onPointerLeave={() => ((hovering.current = false), arm())}
      onFocus={() => (hovering.current = true)}
      onBlur={() => ((hovering.current = false), arm())}
    >
      <div className="seg" role="tablist" aria-label="Drawer view">
        {tabs.map(([id, label, Icon]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}>
            <Icon size={14} aria-hidden /> {label}
          </button>
        ))}
      </div>
      <div className="drawer-body" aria-live="polite">
        {view === 'receipt' &&
          (latest ? (
            <Suspense fallback={<ReceiptCard r={latest} fresh={latest.id === freshId} chainOk={chain?.ok} />}>
              <SwipeReceipt
                key={latest.id}
                r={latest}
                fresh={latest.id === freshId}
                chainOk={chain?.ok}
                onUndo={onUndo}
                onShare={onShare}
              />
            </Suspense>
          ) : null)}
        {view === 'ghosts' && (
          <>
            <Suspense>
              <Meter tape={tape} />
            </Suspense>
            {ghostNames.length ? (
              <ul className="ghost-list">
                {ghostNames.map((g) => (
                  <li key={g.id}>
                    <span>{g.name}</span>
                    <button type="button" className="soft" onClick={() => onWhy(g.name)}>
                      Why?
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dim">No unexplained changes. Calm night.</p>
            )}
          </>
        )}
        {view === 'tape' && (
          <>
            {chain && <ChainBadge chain={chain} />}
            <TimelineList receipts={[...tape].reverse()} />
          </>
        )}
      </div>
    </aside>
  );
}
