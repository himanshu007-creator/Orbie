import { useEffect, useState } from 'react';
import { Tally } from '../ui/Tally.tsx';
import { boot } from './boot.ts';
import { Landing } from './Landing.tsx';
import { Splash } from './Splash.tsx';
import { parseRoute, useHash } from './route.ts';

type Live = Awaited<ReturnType<typeof boot>>;

/** Renders the landing page straight away; the live app takes over as soon as its chunks and the session are ready. */
export function Root() {
  const route = parseRoute(useHash());
  const [live, setLive] = useState<Live>();
  useEffect(() => void boot().then(setLive), []);
  return (
    <>
      <Splash route={route.name} />
      {live ? (
        <live.Shell session={live.session} bus={live.bus} />
      ) : (
        <div className="shell" data-route={route.name}>
          {route.name === 'landing' ? (
            <Landing />
          ) : (
            <div className="scene-loading">
              <Tally state="thinking" size={96} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
