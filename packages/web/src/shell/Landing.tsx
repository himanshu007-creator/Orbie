import { ArrowDown, Check, Copy, ExternalLink, Code, Heart, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { runBench } from '@receipts/bench';
import type { Receipt } from '@receipts/core';
import { flyToOverview, flyToRoom } from '../scene/shots.ts';
import { scene } from '../scene/store.ts';
import { ReceiptCard } from '../ui/Receipt.tsx';
import { useTween } from '../ui/useTween.ts';
import { Tally } from '../ui/Tally.tsx';
import { LandingNav, SECTIONS, inFlight, jump } from './LandingNav.tsx';
import { CREATOR, tracked } from './links.ts';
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
        Naive assistant on the left, the same assistant with Orbie on the right. Replicas of reported failure patterns,
        run on simulated agents.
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

// The page is built twice on load (once before the app boots, once inside it), so where you had scrolled to is kept.
let remembered = 0;

/** Seven full-height sections; scrolling steers the one camera that lives behind the page. */
export function Landing() {
  const root = useRef<HTMLElement>(null);
  const [proofSeen, setProofSeen] = useState(false);
  const [active, setActive] = useState('hero');
  const [hint, setHint] = useState(true);

  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = remembered;
    if (inFlight && Date.now() < inFlight.until) jump(inFlight.id);
  }, []);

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
        if (el.dataset.shot === 'overview') flyToOverview(calm(), true);
        else flyToRoom(el.dataset.shot ?? '', calm(), true);
      },
      { root: root.current, threshold: [0.5, 0.75] },
    );
    root.current?.querySelectorAll('[data-shot]').forEach((el) => io.observe(el));
    // Which section is on screen, for the bar and for the arrow keys: the last one whose top has passed 40% of the way
    // down the view. Position beats visibility ratios, which break on sections taller than the screen.
    let current = 'hero';
    const scroller = root.current;
    const pick = () => {
      if (!scroller) return;
      const line = scroller.scrollTop + scroller.clientHeight * 0.4;
      const here =
        SECTIONS.filter((x) => (document.getElementById(x.id)?.offsetTop ?? Infinity) <= line).at(-1)?.id ?? 'hero';
      if (here !== current) setActive((current = here));
    };
    scroller?.addEventListener('scroll', pick, { passive: true });
    pick();

    // Up and down move one section at a time. Typing, selecting and the menus keep their own arrow keys.
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable], [role=menu], [role=listbox]')) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const ids = SECTIONS.map((s) => s.id);
      const at = Math.max(0, ids.indexOf(current as never));
      const to =
        e.key === 'ArrowDown' || e.key === 'PageDown'
          ? at + 1
          : e.key === 'ArrowUp' || e.key === 'PageUp'
            ? at - 1
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? ids.length - 1
                : undefined;
      if (to === undefined) return;
      e.preventDefault();
      setHint(false);
      jump(ids[Math.max(0, Math.min(ids.length - 1, to))]!, !calm());
    };
    addEventListener('keydown', onKey);
    return () => (
      io.disconnect(),
      scroller?.removeEventListener('scroll', pick),
      removeEventListener('keydown', onKey),
      scene.set({ orbit: false })
    );
  }, []);

  return (
    <>
      <LandingNav active={active} />
      <main
        className="page landing"
        ref={root}
        id="main"
        data-active={active}
        onScroll={(e) => (remembered = e.currentTarget.scrollTop)}
      >
        <a className="skip" href="#hero">
          Skip to the content
        </a>

        <Section id="hero" shot="overview" orbit>
          <div className="copy">
            <a className="badge" href="#why" onClick={(e) => (e.preventDefault(), jump('why'))}>
              <Trophy size={14} aria-hidden /> Amazon Developer Hackathon · Alexa+ track
            </a>
            <p className="meet">
              <Tally state="happy" size={40} />
              <span>
                <b>Meet Orbie</b>, the ghost who keeps a receipt for everything your smart home does.
              </span>
            </p>
            <h1>Your assistant acts. Orbie proves it.</h1>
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
                <a className="soft big" href={tracked(REPO, 'hero-github')} target="_blank" rel="noreferrer">
                  <ExternalLink size={18} aria-hidden /> GitHub
                </a>
              )}
            </div>
            <p className="dim">The assistant in the demo is simulated. Your home can be real.</p>
          </div>
          <TypedReceipt />
          {hint && (
            <p className="scrollhint" aria-hidden>
              <ArrowDown size={14} /> Use <kbd>↓</kbd> <kbd>↑</kbd> to move between sections
            </p>
          )}
        </Section>

        <Section id="why" shot="living">
          <div className="copy">
            <h2>Why Orbie exists</h2>
            <p className="lead">
              Voice assistants have started to do things for us: lights, locks, heating, the freezer. When one of them
              gets it wrong at 2 AM, all you get is a shrug.
            </p>
            <p>
              Banks solved this long ago with receipts. Orbie brings the same idea to your home: every action is written
              down, fenced to what you meant, reversible, and explained honestly, even when the honest answer is "I did
              not do that."
            </p>
            <p className="dim">
              It works with any assistant that speaks MCP, and with your home through Home Assistant.
            </p>
          </div>
          <div className="credits">
            <article className="card">
              <small className="dim">Built for</small>
              <h3>
                <Trophy size={16} aria-hidden /> Amazon Developer Hackathon
              </h3>
              <p>Entered in the Alexa+ track, where agents act in the real world and trust is the hard part.</p>
            </article>
            <article className="card">
              <small className="dim">Inspired and empowered by</small>
              <h3>
                <Sparkles size={16} aria-hidden /> Kiro
              </h3>
              <p>
                Planned, specified and built with Kiro's spec-driven workflow.{' '}
                <a href={tracked('https://kiro.dev', 'why-kiro')} target="_blank" rel="noreferrer">
                  Meet Kiro
                </a>
              </p>
            </article>
            <article className="card maker">
              <small className="dim">Built by</small>
              <h3>
                <Heart size={16} aria-hidden /> {CREATOR.name}
              </h3>
              <p>Made with care by an independent developer. Say hello, or star the project.</p>
              <a className="soft" href={tracked(CREATOR.url, 'why-creator')} target="_blank" rel="noreferrer">
                <Code size={16} aria-hidden /> {CREATOR.handle}
              </a>
            </article>
          </div>
        </Section>

        <section id="problem" className="band tall" data-shot="overview">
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
            <p className="lead">Orbie is an MCP server (Streamable HTTP). Any MCP client can connect to it.</p>
            <Copyable text={MCP_URL} />
            <pre className="snippet">{`{ "mcpServers": { "receipts": { "url": "${MCP_URL}" } } }`}</pre>
            <Copyable
              text={`npx @modelcontextprotocol/inspector --cli ${MCP_URL} --transport http --method tools/list`}
            />
          </div>
        </Section>

        <Section id="docs" shot="office">
          <div className="copy docs">
            <h2>Set it up yourself. No coding needed.</h2>
            <ol className="guide">
              <li>
                <b>Look around first</b>
                Nothing to install. This page runs a whole practice home in your browser, and what you change is saved
                on this device only.
              </li>
              <li>
                <b>Run it on your own computer</b>
                Install{' '}
                <a
                  href={tracked('https://www.docker.com/products/docker-desktop/', 'docs-docker')}
                  target="_blank"
                  rel="noreferrer"
                >
                  Docker Desktop
                </a>
                , download the project (the green Code button, then Download ZIP) and unzip it. In that folder, type{' '}
                <code>docker compose up</code> and open <code>localhost:3001</code>.
              </li>
              <li>
                <b>Connect your home</b>
                Press <em>Set up my home</em>, choose <em>Connect Home Assistant</em>, and paste your address and token
                (in Home Assistant: your profile, Security, Long-lived access tokens). It starts in <em>Preview</em>:
                nothing real is touched until you turn on live control and type a sentence to confirm.
              </li>
              <li>
                <b>Use your own AI (optional)</b>
                Copy <code>.env.example</code> to <code>.env</code> and fill in <code>LLM_BASE_URL</code>,{' '}
                <code>LLM_API_KEY</code> and <code>LLM_MODEL</code>. OpenAI, Groq, OpenRouter, or a model on your own
                computer all work. With no key, everything still works with plain commands.
              </li>
            </ol>
            {REPO && (
              <a
                className="soft"
                href={tracked(`${REPO}/blob/main/SETUP.md`, 'docs-setup')}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={16} aria-hidden /> Full step-by-step guide
              </a>
            )}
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
              <b>Inspired and empowered by Kiro</b> · Built for the Amazon Developer Hackathon (Alexa+ track) · Made by{' '}
              <a href={tracked(CREATOR.url, 'footer-creator')} target="_blank" rel="noreferrer">
                {CREATOR.handle}
              </a>
            </p>
            <p>
              The assistant is simulated; your home can be real, and a real home starts in preview mode that never calls
              a service.
            </p>
            <p>No audio is stored. Shared receipts are redacted and live in the link, never on a server.</p>
            {REPO && (
              <a href={tracked(REPO, 'footer-github')} target="_blank" rel="noreferrer">
                Source on GitHub
              </a>
            )}
          </footer>
        </Section>
      </main>
    </>
  );
}
