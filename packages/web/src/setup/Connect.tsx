import { ChevronLeft, Link2, Plug, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEMO_TOKEN, LIVE_PHRASE, configFromImport, type Candidate, type HomeDraft } from '@receipts/core';
import { DEMO_URL, type HaStatus } from '../client/ha.ts';
import type { App } from '../state/app.ts';
import { sfx } from '../ui/sfx.ts';

interface Row {
  candidate: Candidate;
  on: boolean;
  name: string;
  room: string;
  guard: boolean;
}

const rowOf = (candidate: Candidate): Row => ({
  candidate,
  on: candidate.selected,
  name: candidate.name,
  room: candidate.area,
  guard: candidate.kind === 'lock' || candidate.style === 'freezer',
});

/** Connect a Home Assistant hub, choose what Receipts may see, and turn it into a home. */
export function Connect({ app, onDone, onBack }: { app: App; onDone(home: HomeDraft): void; onBack(): void }) {
  const link = app.ha;
  const [status, setStatus] = useState<HaStatus>();
  const [url, setUrl] = useState(link.kind === 'demo' ? DEMO_URL : '');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[]>();
  const [phrase, setPhrase] = useState('');

  useEffect(
    () => void link.status().then(setStatus, () => setStatus({ configured: false, liveAllowed: false, live: false })),
    [link],
  );

  const connect = () => {
    setBusy(true);
    setError('');
    link
      .entities(link.kind === 'demo' ? { url, token } : undefined)
      .then(
        (found) => {
          setRows(found.map(rowOf));
          sfx.ding();
        },
        (e: unknown) => {
          setError(e instanceof Error ? e.message : String(e));
          sfx.error();
        },
      )
      .finally(() => setBusy(false));
  };
  const patch = (i: number, p: Partial<Row>) => setRows((r) => r!.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const chosen = rows?.filter((r) => r.on) ?? [];
  const live = async (on: boolean) => {
    try {
      await link.setLive(on, phrase);
      setStatus(await link.status());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (rows)
    return (
      <>
        <h2>Choose what Orbie can see</h2>
        <p className="dim">
          Found {rows.length} things. Lights and switches are ticked; locks and thermostats are not, so nothing
          sensitive comes along by accident. Locks you do import are protected.
        </p>
        <ul className="rows tight pick">
          {rows.map((r, i) => (
            <li key={r.candidate.entity_id}>
              <input
                type="checkbox"
                checked={r.on}
                aria-label={`Import ${r.name}`}
                onChange={(e) => patch(i, { on: e.target.checked })}
              />
              <input
                type="text"
                value={r.name}
                maxLength={32}
                aria-label="Name"
                onChange={(e) => patch(i, { name: e.target.value })}
              />
              <input
                type="text"
                value={r.room}
                maxLength={24}
                aria-label="Room"
                onChange={(e) => patch(i, { room: e.target.value })}
              />
              <span className="tag">{r.candidate.kind}</span>
            </li>
          ))}
        </ul>
        {link.kind === 'server' && status && (
          <div className="mode" data-live={status.live}>
            <p>
              <ShieldCheck size={14} aria-hidden /> <b>{status.live ? 'Live control is on' : 'Preview mode'}</b>.{' '}
              {status.live
                ? 'Orbie really switches your devices.'
                : 'Orbie plans and records everything but never touches a device. Receipts say DRY RUN.'}
            </p>
            {status.liveAllowed ? (
              status.live ? (
                <button type="button" className="soft" onClick={() => void live(false)}>
                  Back to preview
                </button>
              ) : (
                <>
                  <label>
                    To control real devices, type: <code>{LIVE_PHRASE}</code>
                    <input type="text" value={phrase} onChange={(e) => setPhrase(e.target.value)} />
                  </label>
                  <button
                    type="button"
                    className="soft"
                    disabled={phrase !== LIVE_PHRASE}
                    onClick={() => void live(true)}
                  >
                    Turn on live control
                  </button>
                </>
              )
            ) : (
              <p className="dim">
                To allow live control, start the server with LIVE=1. Unlocking a door always needs a hold-to-confirm.
              </p>
            )}
          </div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="soft" onClick={() => setRows(undefined)}>
            <ChevronLeft size={16} aria-hidden /> Back
          </button>
          <button
            type="button"
            className="btn"
            disabled={!chosen.length}
            onClick={() =>
              onDone(
                configFromImport(
                  'My home',
                  chosen.map((r) => ({
                    candidate: r.candidate,
                    name: r.name.trim() || r.candidate.name,
                    room: r.room.trim() || 'Home',
                    protected: r.guard,
                  })),
                ),
              )
            }
          >
            Use {chosen.length} {chosen.length === 1 ? 'device' : 'devices'}
          </button>
        </div>
      </>
    );

  if (link.kind === 'server' && status && !status.configured)
    return (
      <>
        <h2>Connect Home Assistant</h2>
        <p>
          This server has no Home Assistant yet. Add two lines to your <code>.env</code> and restart:
        </p>
        <pre className="code">{'HA_URL=http://homeassistant.local:8123\nHA_TOKEN=<your long-lived access token>'}</pre>
        <p className="dim">
          No hub to hand? Run <code>npm run mock-ha</code> in a second terminal and use http://127.0.0.1:8123 with the
          token it prints.
        </p>
        <div className="actions">
          <button type="button" className="soft" onClick={onBack}>
            <ChevronLeft size={16} aria-hidden /> Back
          </button>
        </div>
      </>
    );

  return (
    <>
      <h2>Connect Home Assistant</h2>
      {link.kind === 'demo' ? (
        <>
          <p className="dim">
            This is the real connection screen. On this page it talks to a practice hub that lives in your browser, so
            nothing leaves your computer and nothing real is controlled.
          </p>
          <label>
            Home Assistant address
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={DEMO_URL}
              inputMode="url"
            />
          </label>
          <label>
            Long-lived access token
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste your token"
              autoComplete="off"
            />
          </label>
          <button type="button" className="soft" onClick={() => (setUrl(DEMO_URL), setToken(DEMO_TOKEN))}>
            <Plug size={14} aria-hidden /> Fill in the practice hub
          </button>
        </>
      ) : (
        <p>
          Orbie will read the devices from <b>{status?.url ?? 'your Home Assistant'}</b>. The access token stays on the
          server and never reaches this page.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="soft" onClick={onBack}>
          <ChevronLeft size={16} aria-hidden /> Back
        </button>
        <button type="button" className="btn" disabled={busy || (link.kind === 'demo' && !token)} onClick={connect}>
          <Link2 size={16} aria-hidden /> {busy ? 'Connecting…' : 'Test connection'}
        </button>
      </div>
    </>
  );
}
