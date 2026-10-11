import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Session } from '../client/session.ts';
import type { Bus } from '../game/events.ts';
import { scene, useScene } from '../scene/store.ts';
import { speakerRoom, type App, type AppState } from '../state/app.ts';
import { useStore } from '../state/store.ts';
import { ConfirmCard } from '../ui/Confirm.tsx';
import { Credits, Shortcuts } from '../ui/Dialogs.tsx';
import { Dock } from '../ui/Dock.tsx';
import type { Redacted } from '../ui/share.ts';
import { Drawer, type DrawerView } from './Drawer.tsx';
import { Playground } from './Playground.tsx';
import { go } from '../shell/route.ts';
import { Tour, tourDone } from './Tour.tsx';
import { UnlockFlash } from '../ui/UnlockFlash.tsx';
import { TopBar } from './TopBar.tsx';

const BenchTable = lazy(() => import('../ui/BenchTable.tsx').then((m) => ({ default: m.BenchTable })));
const ShareSheet = lazy(() => import('../ui/ShareSheet.tsx').then((m) => ({ default: m.ShareSheet })));
const SharedReceipt = lazy(() => import('../ui/ShareSheet.tsx').then((m) => ({ default: m.SharedReceipt })));
const StampBook = lazy(() => import('../ui/StampBook.tsx').then((m) => ({ default: m.StampBook })));
const FloorPlan = lazy(() => import('../ui/FloorPlan.tsx'));

type Sheet = 'playground' | 'stamps' | 'bench' | 'keys' | 'credits' | 'tour';
const SPEECH_MS = 6000;

interface Props {
  app: App;
  session: Session;
  bus: Bus;
  shared?: Redacted;
  onCloseShared(): void;
}

/** The calm screen: a top bar, a dock, and everything else only when it has something to say. */
export function Hud({ app, session, bus, shared, onCloseShared }: Props) {
  const use = <T,>(pick: (x: AppState) => T) => useStore(app.store, pick);
  const devices = use((x) => x.devices);
  const ghostIds = use((x) => x.ghostIds);
  const ghostList = use((x) => x.ghosts);
  const tape = use((x) => x.tape);
  const chain = use((x) => x.chain);
  const freshId = use((x) => x.freshId);
  const reply = use((x) => x.reply);
  const story = use((x) => x.story);
  const mascot = use((x) => x.mascot);
  const busy = use((x) => x.busy);
  const chips = use((x) => x.chips);
  const muted = use((x) => x.muted);
  const calm = use((x) => x.calm);
  const speak = use((x) => x.speak);
  const unlocks = use((x) => x.unlocks);
  const view = use((x) => x.view);
  const config = use((x) => x.config);
  const sharing = use((x) => x.sharing);
  const draft = use((x) => x.draft);
  const xp = useStore(app.game, (g) => g.xp);
  const cases = useStore(app.game, (g) => g.cases);
  const stamps = useStore(app.game, (g) => g.stamps);
  const speech = useScene((s) => s.speech);
  const [sheet, setSheet] = useState<Sheet>();
  const [listening, setListening] = useState(false);
  const ready = use((x) => x.ready);
  // First visit: offer the tour once the house has loaded. Automated browsers (tests) skip it.
  useEffect(() => {
    if (!ready || tourDone() || navigator.webdriver) return;
    const t = setTimeout(() => setSheet((s) => s ?? 'tour'), 1800);
    return () => clearTimeout(t);
  }, [ready]);
  const [request, setRequest] = useState<{ view: DrawerView; n: number }>();
  const asked = useRef(0);

  // Ghost events open the drawer on the Ghosts view; receipts open it on the receipt.
  useEffect(() => {
    const ask = (view: DrawerView) => setRequest({ view, n: ++asked.current });
    return bus.subscribe((e) => (e === 'cycle' || e === 'unexplained' || e === 'summoned' ? ask('ghosts') : undefined));
  }, [bus]);

  // Orbie says each reply for a few seconds; the Tape keeps the history.
  useEffect(() => {
    if (!reply) return;
    const tools = reply.calls.map((c) => c.name).join(' → ');
    const via = reply.via === 'ai' ? '✨ AI' : reply.via === 'rules' && session.llm ? '⚡ instant' : '';
    const text = story ? `${story.title}. ${story.story}` : reply.text;
    scene.set({ speech: { text, meta: [via, tools].filter(Boolean).join(' · ') } });
    const t = setTimeout(() => scene.set({ speech: undefined }), SPEECH_MS);
    return () => clearTimeout(t);
  }, [reply, story, session.llm]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (e.key === '?') setSheet('keys');
      if (k === 'p') setSheet('playground');
      if (k === 'u') void app.send('undo that', false);
      if (k === 's') void app.send('share that', false);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [app]);

  const awaiting = reply?.awaiting;
  const close = () => setSheet(undefined);

  return (
    <div className="hud">
      <TopBar
        xp={xp}
        cases={cases}
        tape={tape}
        mascot={listening ? 'listening' : mascot}
        ghosts={ghostIds.size > 0}
        ai={!!session.llm}
        muted={muted}
        speak={speak}
        calm={calm}
        view={view}
        onFill={app.fill}
        onOpen={(what) => (what === 'tape' ? setRequest({ view: 'tape', n: ++asked.current }) : setSheet(what))}
        onToggle={(what) =>
          what === 'sound'
            ? app.toggleMuted()
            : what === 'speak'
              ? app.toggleSpeak()
              : what === 'calm'
                ? app.toggleCalm()
                : app.setView(view === '3d' ? '2d' : '3d')
        }
      />

      {view === '2d' && (
        <>
          <div className="plan2d">
            <Suspense fallback={<div className="skeleton plan-skel" />}>
              <FloorPlan
                devices={devices}
                ghostIds={ghostIds}
                room={speakerRoom(config)}
                tape={tape}
                freshId={freshId}
                busy={busy}
                onTap={(d) => app.tap(d)}
                onWhy={(d) => app.send(`why did the ${d.name} change?`, false)}
              />
            </Suspense>
          </div>
          {speech && (
            <div className="bubble flat">
              <p>{speech.text}</p>
            </div>
          )}
        </>
      )}
      <p className="sr" role="status" aria-live="polite">
        {reply?.text}
      </p>

      <Drawer
        tape={tape}
        freshId={freshId}
        chain={chain}
        request={request}
        ghosts={ghostList}
        onPlayground={() => setSheet('playground')}
        onUndo={() => app.send('undo that', false)}
        onShare={app.share}
        onWhy={(name) => app.send(`why did the ${name} change?`, false)}
      />

      <UnlockFlash item={unlocks[0]} calm={calm} onDone={app.dismissUnlock} />
      {awaiting?.needs_confirmation && <ConfirmCard plan={awaiting} onConfirm={app.confirm} onCancel={app.cancel} />}
      <Dock
        chips={chips}
        busy={busy}
        draft={draft}
        serverStt={!!session.stt}
        onSend={app.send}
        onCommand={(c) => {
          const a = c.action;
          if (a.kind === 'open')
            a.what === 'tape' ? setRequest({ view: 'tape', n: ++asked.current }) : setSheet(a.what);
          else if (a.kind === 'toggle')
            a.what === 'sound' ? app.toggleMuted() : a.what === 'speak' ? app.toggleSpeak() : app.toggleCalm();
          else if (a.kind === 'go') go(a.to);
        }}
        onListening={setListening}
      />

      {sheet === 'tour' && <Tour onClose={close} />}
      {sheet === 'credits' && <Credits onClose={close} />}
      {sheet === 'keys' && <Shortcuts onClose={close} />}
      <Suspense>
        {sheet === 'playground' && (
          <Playground
            onRun={app.chaos}
            onClose={close}
            busy={busy}
            ai={!!session.llm}
            highlight={(cases.c2 ?? 0) === 0 && (cases.c1 ?? 0) >= 1}
          />
        )}
        {sheet === 'stamps' && <StampBook stamps={stamps} onClose={close} />}
        {sheet === 'bench' && (
          <BenchTable
            onClose={close}
            onCleared={(levels, all) =>
              app.publish(...levels.map((id) => `bench:${id}` as const), ...(all ? (['boss'] as const) : []))
            }
          />
        )}
        {sharing && <ShareSheet receipt={sharing} onClose={app.closeShare} onShared={() => app.publish('shared')} />}
        {shared && <SharedReceipt red={shared} onClose={onCloseShared} />}
      </Suspense>
    </div>
  );
}
