import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Toaster } from 'sonner';
import type { Session } from '../client/session.ts';
import type { Bus } from '../game/events.ts';
import { flyToOverview } from '../scene/shots.ts';
import { scene } from '../scene/store.ts';
import { createApp, type AppState } from '../state/app.ts';
import { useStore } from '../state/store.ts';
import { Tally } from '../ui/Tally.tsx';
import type { Redacted } from '../ui/share.ts';
import { Landing } from './Landing.tsx';
import { parseRoute, useHash } from './route.ts';

const HouseScene = lazy(() => import('../scene/HouseScene.tsx'));
const Hud = lazy(() => import('../hud/Hud.tsx').then((m) => ({ default: m.Hud })));

// Where the house sits for each page: left of the text on the landing page and in the wizard, centred in the app.
const FOCAL = { landing: 3.2, app: 0, setup: 3.4 } as const;

/**
 * One persistent canvas lives here for every page, so the camera keeps flying as you move from the landing page into
 * the app. Pages are overlays on top of it.
 */
export function Shell({ session, bus }: { session: Session; bus: Bus }) {
  const route = parseRoute(useHash());
  const app = useMemo(() => createApp(session, bus), [session, bus]);
  const use = <T,>(pick: (x: AppState) => T) => useStore(app.store, pick);
  const view = use((x) => x.view);
  const calm = use((x) => x.calm);
  const devices = use((x) => x.devices);
  const ghostIds = use((x) => x.ghostIds);
  const [shared, setShared] = useState<Redacted>();
  const [hidden, setHidden] = useState(document.hidden);

  useEffect(() => void app.refresh(), [app]);
  useEffect(() => {
    document.documentElement.dataset.calm = String(calm);
  }, [calm]);
  useEffect(() => scene.set({ focal: FOCAL[route.name] }), [route.name]);
  // Entering the app from the landing page flies the camera to the overview; Calm and reduced motion cut instead.
  useEffect(() => {
    if (route.name === 'app') flyToOverview(app.store.get().calm);
  }, [route.name, app]);

  // A share link is untrusted input, so it is decoded (and validated) only when someone actually opens one.
  useEffect(() => {
    if (route.share === undefined) return;
    void import('../ui/share.ts').then((m) => m.fromHash(`#/r/${route.share}`)).then(setShared);
  }, [route.share]);

  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  return (
    <div
      className={`shell ${view === '2d' ? 'aurora' : ''}`}
      data-route={route.name}
      data-view={view}
      data-paused={hidden || calm}
    >
      <Toaster theme="dark" position="top-center" />
      {view === '3d' && (
        <Suspense
          fallback={
            route.name === 'app' ? (
              <div className="scene-loading">
                <Tally state="thinking" size={96} />
              </div>
            ) : null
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
        </Suspense>
      )}
      {view === '3d' && (
        <ul className="sr" aria-label="Devices">
          {devices.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => app.tap(d)}>
                {d.name}, {d.state}
              </button>
            </li>
          ))}
        </ul>
      )}
      {route.name === 'landing' && <Landing />}
      {route.name === 'app' && (
        <Hud app={app} session={session} bus={bus} shared={shared} onCloseShared={() => setShared(undefined)} />
      )}
      {route.name === 'setup' && (
        <div className="page">
          <p>Set up my home</p>
        </div>
      )}
    </div>
  );
}
