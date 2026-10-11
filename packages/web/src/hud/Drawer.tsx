import { Ghost, Moon, Receipt as ReceiptIcon, ScrollText, Sparkles } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Receipt } from '@receipts/core';
import type { ToolOut } from '@receipts/core';
import { scene } from '../scene/store.ts';
import { ReceiptCard } from '../ui/Receipt.tsx';
import { Tally } from '../ui/Tally.tsx';
import { ChainBadge, TimelineList } from '../ui/Timeline.tsx';

const SwipeReceipt = lazy(() => import('../ui/SwipeReceipt.tsx'));
const Meter = lazy(() => import('../ui/Meter.tsx'));

export type DrawerView = 'receipt' | 'ghosts' | 'tape';
const COLLAPSE_MS = 8000;

interface Props {
  tape: Receipt[];
  freshId?: string;
  chain?: ToolOut<'receipts_timeline'>['chain'];
  ghosts: { id: string; name: string; count: number; periodMin?: number }[];
  onPlayground(): void;
  /** Bumped by the shell when something wants the drawer: which view to show. */
  request?: { view: DrawerView; n: number };
  onUndo(): void;
  onShare(r: Receipt): void;
  onWhy(name: string): void;
}

// Slides in when something is worth reading, folds to a small "Tape" tab after a few seconds, and tells the camera
// whether to leave room for it, so the house is never hidden behind it.
export function Drawer({ tape, freshId, chain, ghosts, request, onUndo, onShare, onWhy, onPlayground }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<DrawerView>('receipt');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hovering = useRef(false);
  /** The Tape tab only appears once the drawer has had something to show this visit. */
  const [seen, setSeen] = useState(false);
  /** A receipt picked from the tape, shown in the Receipt tab; and the ones swiped away. */
  const [openId, setOpenId] = useState<string>();
  const [cleared, setCleared] = useState<ReadonlySet<string>>(new Set());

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
    if (freshId) (setOpenId(undefined), show('receipt'));
  }, [freshId]);
  useEffect(() => scene.set({ drawer: open }), [open]);
  useEffect(() => () => scene.set({ drawer: false }), []);

  const latest = (openId && tape.find((r) => r.id === openId)) || tape.at(-1);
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
      aria-label="Receipts drawer"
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
          (latest && !cleared.has(latest.id) ? (
            <>
              <Suspense fallback={<ReceiptCard r={latest} fresh={latest.id === freshId} chainOk={chain?.ok} />}>
                <SwipeReceipt
                  key={latest.id}
                  r={latest}
                  fresh={latest.id === freshId}
                  chainOk={chain?.ok}
                  onUndo={onUndo}
                  onShare={() => onShare(latest)}
                  onClear={() => setCleared((c) => new Set(c).add(latest.id))}
                />
              </Suspense>
              {openId && latest.id !== tape.at(-1)?.id && (
                <button type="button" className="soft" onClick={() => setOpenId(undefined)}>
                  Back to the latest receipt
                </button>
              )}
            </>
          ) : (
            <div className="empty">
              <Tally state="sleepy" size={64} />
              <b>Receipt cleared</b>
              <p className="dim">It is still on the tape, safe and verified.</p>
              <button type="button" className="soft" onClick={() => setView('tape')}>
                <ScrollText size={14} aria-hidden /> Open the tape
              </button>
            </div>
          ))}
        {view === 'ghosts' && (
          <>
            <Suspense>
              <Meter tape={tape} />
            </Suspense>
            {ghosts.length ? (
              <ul className="ghost-list">
                {ghosts.map((g) => (
                  <li key={g.id}>
                    <Ghost size={20} aria-hidden />
                    <span>
                      <b>{g.name}</b>
                      <small>
                        {g.count} change{g.count === 1 ? '' : 's'} with no known cause
                        {g.periodMin ? `, about every ${g.periodMin} min` : ''}
                      </small>
                    </span>
                    <button type="button" className="soft" onClick={() => onWhy(g.name)}>
                      Why?
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty">
                <Moon size={26} aria-hidden />
                <b>A calm night</b>
                <p className="dim">Nothing has changed on its own. Want to see what a haunting looks like?</p>
                <button type="button" className="soft" onClick={onPlayground}>
                  <Sparkles size={14} aria-hidden /> Summon a ghost
                </button>
              </div>
            )}
          </>
        )}
        {view === 'tape' && (
          <>
            {chain && <ChainBadge chain={chain} />}
            <TimelineList
              receipts={[...tape].reverse()}
              onOpen={(r) => {
                setOpenId(r.id);
                setView('receipt');
              }}
            />
          </>
        )}
      </div>
    </aside>
  );
}
