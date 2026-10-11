import { BookMarked, Box, CircleHelp, Info, Map as MapIcon, Moon, Trophy, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Toaster } from 'sonner';
import type { Session } from './client/session.ts';
import type { Bus } from './game/events.ts';
import { scene } from './scene/store.ts';
import { createApp, SPEAKER_ROOM, type AppState } from './state/app.ts';
import { useStore } from './state/store.ts';
import { isLow } from './ai/energy.ts';
import { energy } from './ai/energy.ts';
import { CaseCard } from './ui/CaseCard.tsx';
import { Chaos } from './ui/Chaos.tsx';
import { EnergyMeter } from './ui/EnergyMeter.tsx';
import { ConfirmCard } from './ui/Confirm.tsx';
import { Credits, Shortcuts } from './ui/Dialogs.tsx';
import { Dock } from './ui/Dock.tsx';
import { RankBar } from './ui/RankBar.tsx';
import { ReceiptCard } from './ui/Receipt.tsx';
import { ChainBadge, TimelineList } from './ui/Timeline.tsx';
import { Tally } from './ui/Tally.tsx';
import type { Redacted } from './ui/share.ts';

const BenchTable = lazy(() => import('./ui/BenchTable.tsx').then((m) => ({ default: m.BenchTable })));
const ShareSheet = lazy(() => import('./ui/ShareSheet.tsx').then((m) => ({ default: m.ShareSheet })));
const SharedReceipt = lazy(() => import('./ui/ShareSheet.tsx').then((m) => ({ default: m.SharedReceipt })));
const StampBook = lazy(() => import('./ui/StampBook.tsx').then((m) => ({ default: m.StampBook })));
const SwipeReceipt = lazy(() => import('./ui/SwipeReceipt.tsx'));
const Meter = lazy(() => import('./ui/Meter.tsx'));
const FloorPlan = lazy(() => import('./ui/FloorPlan.tsx'));
const HouseScene = lazy(() => import('./scene/HouseScene.tsx'));

type Dialog = 'credits' | 'keys' | 'bench' | 'stamps';

export function App({ session, bus }: { session: Session; bus: Bus }) {
  const app = useMemo(() => createApp(session, bus), [session, bus]);
  const use = <T,>(pick: (x: AppState) => T) => useStore(app.store, pick);
  const devices = use((x) => x.devices);
  const ghostIds = use((x) => x.ghostIds);
  const tape = use((x) => x.tape);
  const chain = use((x) => x.chain);
  const freshId = use((x) => x.freshId);
  const reply = use((x) => x.reply);
  const said = use((x) => x.said);
  const mascot = use((x) => x.mascot);
  const busy = use((x) => x.busy);
  const chips = use((x) => x.chips);
  const muted = use((x) => x.muted);
  const calm = use((x) => x.calm);
  const naive = use((x) => x.naive);
  const sharing = use((x) => x.sharing);
  const draft = use((x) => x.draft);
  const view = use((x) => x.view);
  const story = use((x) => x.story);
  const sleepy = useStore(energy, () => isLow()) && !!session.llm;
  const xp = useStore(app.game, (g) => g.xp);
  const cases = useStore(app.game, (g) => g.cases);
  const stamps = useStore(app.game, (g) => g.stamps);
  const [splash, setSplash] = useState(true);
  const [dialog, setDialog] = useState<Dialog>();
  const [listening, setListening] = useState(false);
  const [shared, setShared] = useState<Redacted>();
  const [hidden, setHidden] = useState(document.hidden);

  useEffect(() => {
    void app.refresh();
    // Only a share link needs zod and the decoder, so ordinary visits never download them up front.
    if (location.hash.startsWith('#/r/'))
      void import('./ui/share.ts').then((m) => m.fromHash(location.hash)).then(setShared);
    const t = setTimeout(() => setSplash(false), 1200);
    return () => clearTimeout(t);
  }, [app]);

  useEffect(() => {
    document.documentElement.dataset.calm = String(calm);
  }, [calm]);

  // Tally in the 3D house acts out whatever mood the UI mascot is in.
  useEffect(() => {
    scene.set({ mascot: listening ? 'listening' : sleepy ? 'sleepy' : mascot });
  }, [listening, sleepy, mascot]);

  // Pausing the aurora while the tab is hidden saves battery; the CSS honours data-paused.
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === '?') setDialog('keys');
      if (e.key.toLowerCase() === 'u') void app.send('undo that', false);
      if (e.key.toLowerCase() === 's') void app.send('share that', false);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [app]);

  const latest = tape.at(-1);
  const awaiting = reply?.awaiting;
  const tools = reply?.calls.map((c) => c.name).join(' → ');
  const close = () => setDialog(undefined);

  return (
    <div className={view === '2d' ? 'aurora app' : 'app'} data-view={view} data-paused={hidden || calm}>
      {splash && (
        <div className="splash" aria-hidden>
          <p>
            Specs by <b>Kiro</b>. Spirit by Tally.
          </p>
        </div>
      )}
      <Toaster theme="dark" position="top-center" />
      {view === '3d' && (
        <Suspense
          fallback={
            <div className="scene-loading">
              <Tally state="thinking" size={96} />
            </div>
          }
        >
          <HouseScene
            devices={devices}
            ghostIds={ghostIds}
            calm={calm}
            bus={bus}
            actions={{
              toggle: app.tap,
              why: (d) => void app.send(`why did the ${d.name} change?`, false),
              timeline: () => void app.send('show the tape', false),
            }}
          />
          <ul className="sr" aria-label="Devices">
            {devices.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => app.tap(d)}>
                  {d.name}, {d.state}
                </button>
              </li>
            ))}
          </ul>
        </Suspense>
      )}
      <header className="top">
        <button type="button" className="tally-btn" onClick={() => setDialog('credits')} aria-label="About Tally">
          <Tally state={listening ? 'listening' : sleepy ? 'sleepy' : mascot} size={56} />
          <Info size={14} aria-hidden />
        </button>
        <h1>
          Receipts <small>SimShow</small>
        </h1>
        <span className="badge" title="Receipts is tested with a simulated assistant. It is not Alexa+.">
          Simulated assistant
        </span>
        <span className="badge dim">{session.local ? 'Browser-only toy' : 'MCP · Streamable HTTP'}</span>
        <RankBar xp={xp} />
        {session.llm && <EnergyMeter />}
        <span className="spacer" />
        {session.naive && (
          <button type="button" className="btn quiet" aria-pressed={!naive} onClick={app.toggleNaive}>
            Receipts: {naive ? 'OFF' : 'ON'}
          </button>
        )}
        <button
          type="button"
          className="btn quiet"
          aria-pressed={!muted}
          onClick={app.toggleMuted}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
        >
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button
          type="button"
          className="btn quiet"
          onClick={() => app.setView(view === '3d' ? '2d' : '3d')}
          aria-label={view === '3d' ? 'Switch to the 2D floor plan' : 'Switch to the 3D house'}
        >
          {view === '3d' ? <MapIcon size={16} aria-hidden /> : <Box size={16} aria-hidden />}{' '}
          {view === '3d' ? '2D' : '3D'}
        </button>
        <button type="button" className="btn quiet" aria-pressed={calm} onClick={app.toggleCalm}>
          <Moon size={16} aria-hidden /> Calm
        </button>
        <button type="button" className="btn quiet" onClick={() => setDialog('stamps')}>
          <BookMarked size={16} aria-hidden /> Stamps
        </button>
        <button type="button" className="btn quiet" onClick={() => setDialog('bench')}>
          <Trophy size={16} aria-hidden /> Bench
        </button>
        <button type="button" className="btn quiet" onClick={() => setDialog('keys')} aria-label="Shortcuts">
          <CircleHelp size={18} />
        </button>
      </header>

      <main className="stage">
        <section className="left" aria-label="Home">
          <div className="speech" aria-live="polite">
            {said && <p className="you">“{said}”</p>}
            {busy && !reply ? (
              <div className="skeleton line" />
            ) : (
              <p className="tally-says">
                {reply?.text ?? 'Hi, I am Tally. I keep a receipt for everything your assistant does.'}
              </p>
            )}
            {story && (
              <p className="story">
                <b>{story.title}.</b> {story.story}
              </p>
            )}
            {tools && (
              <p className="tools mono">
                {reply?.via === 'ai' ? '✨ AI' : reply?.via === 'rules' && session.llm ? '⚡ instant' : null} via MCP:{' '}
                {tools}
              </p>
            )}
          </div>
          {view === '2d' && (
            <Suspense fallback={<div className="skeleton plan-skel" />}>
              <FloorPlan
                devices={devices}
                ghostIds={ghostIds}
                room={SPEAKER_ROOM}
                tape={tape}
                freshId={freshId}
                busy={busy}
                onTap={(d) =>
                  app.send(`turn ${d.state === 'on' || d.state === 'unlocked' ? 'off' : 'on'} the ${d.name}`, false)
                }
                onWhy={(d) => app.send(`why did the ${d.name} change?`, false)}
              />
            </Suspense>
          )}
          <Chaos onRun={app.chaos} busy={busy} ai={!!session.llm} />
        </section>

        <section className="right" aria-label="Receipts">
          <CaseCard cases={cases} onHint={app.fill} />
          <div className="slot" aria-live="polite">
            {busy && !latest ? (
              <div className="skeleton paper-skel" />
            ) : latest ? (
              <Suspense fallback={<ReceiptCard key={latest.id} r={latest} fresh={latest.id === freshId} />}>
                <SwipeReceipt
                  key={latest.id}
                  r={latest}
                  fresh={latest.id === freshId}
                  onUndo={() => app.send('undo that', false)}
                  onShare={() => app.send('share that', false)}
                />
              </Suspense>
            ) : (
              <p className="empty">Your first receipt prints here.</p>
            )}
          </div>
          {chain && <ChainBadge chain={chain} />}
          <Suspense>
            <Meter tape={tape} />
          </Suspense>
          {tape.length > 1 && (
            <>
              <h2 className="tape-title">Receipt tape</h2>
              <TimelineList receipts={tape.slice(0, -1).reverse()} />
            </>
          )}
        </section>
      </main>

      {awaiting?.needs_confirmation && <ConfirmCard plan={awaiting} onConfirm={app.confirm} onCancel={app.cancel} />}
      <Dock
        chips={chips}
        busy={busy}
        draft={draft}
        serverStt={!!session.llm}
        onSend={app.send}
        onListening={setListening}
      />
      <footer className="foot">
        <a href="https://kiro.dev" target="_blank" rel="noreferrer">
          Built with Kiro · spec-driven
        </a>
      </footer>

      {dialog === 'credits' && <Credits onClose={close} />}
      {dialog === 'keys' && <Shortcuts onClose={close} />}
      <Suspense>
        {dialog === 'stamps' && <StampBook stamps={stamps} onClose={close} />}
        {dialog === 'bench' && (
          <BenchTable
            onClose={close}
            onCleared={(levels, all) =>
              app.publish(...levels.map((id) => `bench:${id}` as const), ...(all ? (['boss'] as const) : []))
            }
          />
        )}
        {sharing && <ShareSheet receipt={sharing} onClose={app.closeShare} onShared={() => app.publish('shared')} />}
        {shared && <SharedReceipt red={shared} onClose={() => setShared(undefined)} />}
      </Suspense>
    </div>
  );
}
