import { Check, Copy, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { runBench } from '@receipts/bench';
import type { Receipt } from '@receipts/core';
import { flyToOverview, flyToRoom } from '../scene/shots.ts';
import { scene } from '../scene/store.ts';
import { ReceiptCard } from '../ui/Receipt.tsx';
import { useTween } from '../ui/useTween.ts';
import { go } from './route.ts';

const REPO = import.meta.env.VITE_REPO_URL;
const MCP_URL = `${location.origin}/mcp`;

// A fixed example, so the page never needs the server to show what a receipt is.
const SAMPLE: Receipt = {
  id: '0001',
  ts: '2026-10-12T02:14:09.000Z',
  kind: 'action',
  actor: 'voice_agent',
  utterance: 'lights off',
  changes: [
    { id: 'light.br_ceiling', from: 'on', to: 'off' },
    { id: 'light.br_bedside', from: 'on', to: 'off' },
  ],
  excluded: [{ id: 'plug.bs_grow', reason: 'protected' }],
  evidence: 'A',
  prev: '0'.repeat(64),
  hash: 'a3f9c1e4b7d2058e6f1a9c3b4d7e2f60a1b8c5d9e3f7a2b6c4d8e1f5a9b3c7d0',
};

const SAMPLE_NAMES: Record<string, string> = {
  'light.br_ceiling': 'Bedroom ceiling light',
  'light.br_bedside': 'Bedside lamp',
  'plug.bs_grow': 'Grow lights',
};

const PROBLEMS = [
  {
    shot: 'basement',
    title: '"Lights off" also turned off the grow lights',
    body: 'A broad command reached a plug that was never a light. Plants and a freezer share the same circuit logic as a lamp.',
  },
  {
    shot: 'hallway',
    title: 'Lights switching on at 2 AM',
    body: 'Something changed a device overnight and nobody could say what. Was it a routine, a switch, or a cloud?',
  },
  {
    shot: 'living',
    title: '"You asked me to." (I didn\'t.)',
    body: 'An assistant explains an action by claiming a request that was never made.',
  },
];

const TAGS = ['Fence', 'Receipt', 'Undo', 'Honest why', 'Ghost hunt'];

function Copyable({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copyable">
      <code>{text}</code>
      <button
        type="button"
        className="soft"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(() => (setDone(true), setTimeout(() => setDone(false), 1500)))
        }
        aria-label={`Copy ${text}`}
      >
        {done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

// "Lights off" types itself, then the receipt prints beside it. With Calm or reduced motion everything is simply there.
function TypedReceipt() {
  const text = 'Lights off';
  const calm =
    document.documentElement.dataset.calm === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [n, setN] = useState(calm ? text.length : 0);
  useEffect(() => {
    if (n >= text.length) return;
    const t = setTimeout(() => setN(n + 1), 110);
    return () => clearTimeout(t);
  }, [n]);
  return (
    <div className="typed" aria-label="Example: saying lights off prints a receipt">
      <p className="mono said">
        “{text.slice(0, n)}”<span className="caret" aria-hidden />
      </p>
      {n >= text.length && <ReceiptCard r={SAMPLE} fresh names={(id) => SAMPLE_NAMES[id] ?? id} />}
    </div>
  );
}

function Stat({ label, from, to, go: start }: { label: string; from: number; to: number; go: boolean }) {
  const a = Math.round(useTween(start ? from : 0));
  const b = Math.round(useTween(start ? to : 0));
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd className="mono">
        <s>{a}</s> → <b>{b}</b>
      </dd>
    </div>
  );
}

type Bench = Awaited<ReturnType<typeof runBench>>['results']['metrics'];

function Proof({ visible }: { visible: boolean }) {
  const [m, setM] = useState<Bench>();
  useEffect(() => {
    if (visible && !m) void import('@receipts/bench').then((b) => b.runBench()).then((r) => setM(r.results.metrics));
  }, [visible, m]);
  return (
    <>
      <dl className="stats">
        <Stat label="Levels passed (of 9)" from={m?.naive.passed ?? 0} to={m?.receipts.passed ?? 0} go={!!m} />
        <Stat
          label="Protected devices touched"
          from={m?.naive.protectedViolations ?? 0}
          to={m?.receipts.protectedViolations ?? 0}
          go={!!m}
        />
        <Stat
          label="Made-up answers"
          from={m?.naive.fabricatedAnswers ?? 0}
          to={m?.receipts.fabricatedAnswers ?? 0}
          go={!!m}
        />
        <Stat
          label="Wrong-target actions"
          from={m?.naive.wrongTargetActions ?? 0}
          to={m?.receipts.wrongTargetActions ?? 0}
          go={!!m}
        />
      </dl>
      <p className="dim">
        Naive assistant on the left, the same assistant with Receipts on the right. Replicas of reported failure
        patterns, run on simulated agents.
      </p>
    </>
  );
}

function Section({ id, shot, orbit, children }: { id: string; shot: string; orbit?: boolean; children: ReactNode }) {
  return (
    <section id={id} className="band" data-shot={shot} data-orbit={orbit}>
      {children}
    </section>
  );
}

/** Seven full-height sections; scrolling steers the one camera that lives behind the page. */
export function Landing() {
  const root = useRef<HTMLElement>(null);
  const [proofSeen, setProofSeen] = useState(false);

  useEffect(() => {
    const calm = () =>
      document.documentElement.dataset.calm === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = new IntersectionObserver(
      (entries) => {
        const best = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const el = best?.target as HTMLElement | undefined;
        if (!el) return;
        scene.set({ orbit: el.dataset.orbit === 'true' });
        if (el.id === 'proof') setProofSeen(true);
        if (el.dataset.shot === 'overview') flyToOverview(calm());
        else flyToRoom(el.dataset.shot ?? '', calm());
      },
      { root: root.current, threshold: [0.5, 0.75] },
    );
    root.current?.querySelectorAll('[data-shot]').forEach((el) => io.observe(el));
    return () => (io.disconnect(), scene.set({ orbit: false }));
  }, []);

  return (
    <main className="page landing" ref={root} id="main">
      <a className="skip" href="#hero">
        Skip to the content
      </a>

      <Section id="hero" shot="overview" orbit>
        <div className="copy">
          <h1>Your assistant acts. Receipts proves it.</h1>
          <p className="lead">
            An MCP server that gives every smart-home action a receipt, a fence, an undo and an honest <em>why</em>.
          </p>
          <div className="ctas">
            <button type="button" className="btn big" onClick={() => go('#/app')}>
              Try the live demo
            </button>
            <button type="button" className="soft big" onClick={() => go('#/setup')}>
              Set up my home
            </button>
            {REPO && (
              <a className="soft big" href={REPO} target="_blank" rel="noreferrer">
                <ExternalLink size={18} aria-hidden /> GitHub
              </a>
            )}
          </div>
          <p className="dim">The assistant in the demo is simulated. Your home can be real.</p>
        </div>
        <TypedReceipt />
      </Section>

      <section id="problem" className="band tall">
        <div className="copy">
          <h2>What goes wrong today</h2>
          <p className="dim">Patterns reported by users in 2026.</p>
        </div>
        <div className="cards">
          {PROBLEMS.map((p) => (
            <article key={p.shot} className="card" data-shot={p.shot}>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
              <small className="dim">Reported by users, 2026</small>
            </article>
          ))}
        </div>
      </section>

      <Section id="how" shot="bedroom">
        <div className="copy">
          <h2>Ask. Receipt. Undo.</h2>
          <ol className="steps">
            <li>
              <b>Ask</b> Say "lights off" in the bedroom.
            </li>
            <li>
              <b>Receipt</b> Two lights go off, the grow lights are fenced, a hash-chained receipt prints.
            </li>
            <li>
              <b>Undo</b> "Undo that" restores the exact previous states, or says what changed since.
            </li>
          </ol>
          <ul className="tags">
            {TAGS.map((t) => (
              <li key={t} className="soft">
                {t}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="proof" shot="overview">
        <div className="copy">
          <h2>Measured, not claimed</h2>
          <Proof visible={proofSeen} />
        </div>
      </Section>

      <Section id="anything" shot="kitchen">
        <div className="copy">
          <h2>Use it with anything</h2>
          <p className="lead">Receipts is an MCP server (Streamable HTTP). Any MCP client can connect to it.</p>
          <Copyable text={MCP_URL} />
          <pre className="snippet">{`{ "mcpServers": { "receipts": { "url": "${MCP_URL}" } } }`}</pre>
          <Copyable
            text={`npx @modelcontextprotocol/inspector --cli ${MCP_URL} --transport http --method tools/list`}
          />
        </div>
      </Section>

      <Section id="home" shot="overview">
        <div className="copy">
          <h2>Your home in two minutes</h2>
          <ol className="steps">
            <li>
              <b>Start</b> Pick a template or import from Home Assistant.
            </li>
            <li>
              <b>Rooms and devices</b> Name them, choose a style, protect what must never be switched off without you.
            </li>
            <li>
              <b>Open it</b> Watch your home appear in 3D and try it.
            </li>
          </ol>
          <Copyable text="docker compose up" />
          <button type="button" className="btn big" onClick={() => go('#/setup')}>
            Set up my home
          </button>
        </div>
      </Section>

      <Section id="footer" shot="overview" orbit>
        <footer className="copy fine">
          <p>
            <b>Built with Kiro</b>
          </p>
          <p>
            The assistant is simulated; your home can be real, and a real home starts in preview mode that never calls a
            service.
          </p>
          <p>No audio is stored. Shared receipts are redacted and live in the link, never on a server.</p>
          <p>Made for the Amazon Developer Hackathon, Alexa+ track.</p>
          {REPO && (
            <a href={REPO} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
          )}
        </footer>
      </Section>
    </main>
  );
}
