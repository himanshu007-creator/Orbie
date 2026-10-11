import { CREATOR, tracked } from '../shell/links.ts';
import { Sheet } from './Sheet.tsx';
import { Tally } from './Tally.tsx';

export const Credits = ({ onClose }: { onClose(): void }) => (
  <Sheet title="About Orbie" onClose={onClose} lead={<Tally state="happy" size={44} />}>
    <p>
      Orbie is the ghost that keeps receipts, and an MCP server that gives every action an AI home assistant takes a
      receipt, a scope fence, an undo and an honest "why". This page is a simulated assistant, not Alexa+.
    </p>
    <p>
      Orbie was specified as Kiro specs (requirements, design, tasks), tested with property-based tests, and kept honest
      by agent hooks. Thank you, Kiro team.{' '}
      <a href={tracked('https://kiro.dev', 'credits-kiro')} target="_blank" rel="noreferrer">
        kiro.dev
      </a>{' '}
      ·{' '}
      <a href={tracked('https://discord.gg/kirodotdev', 'credits-discord')} target="_blank" rel="noreferrer">
        Discord
      </a>
    </p>
    <p>
      Built for the Amazon Developer Hackathon (Alexa+ track) by{' '}
      <a href={tracked(CREATOR.url, 'credits-creator')} target="_blank" rel="noreferrer">
        {CREATOR.handle}
      </a>
      .
    </p>
    <p className="dim">
      The 3D house is built from primitives with React Three Fiber; no third-party assets were used.
    </p>
    <h3>Voice privacy</h3>
    <p className="dim">
      Voice uses your browser's built-in speech recognition. In Chrome and Edge the browser vendor's service transcribes
      the audio; Orbie never receives audio, and no audio or video is stored. Typing works everywhere, including
      Firefox.
    </p>
  </Sheet>
);

const GROUPS: { title: string; keys: [string[], string][] }[] = [
  {
    title: 'Talk to Orbie',
    keys: [
      [['/'], 'Open the command list'],
      [['Hold', 'Space'], 'Talk (when the box is empty)'],
      [['Enter'], 'Send, or confirm a plan'],
    ],
  },
  {
    title: 'Look around the house',
    keys: [
      [['←', '→'], 'Previous or next room'],
      [['1', '…', '9'], 'Jump to a room'],
      [['0'], 'Back to the whole house'],
      [['Esc'], 'Close controls or a dialog'],
    ],
  },
  {
    title: 'Quick actions',
    keys: [
      [['U'], 'Undo the last action'],
      [['S'], 'Share the latest receipt'],
      [['W'], 'Ask why about the focused device'],
      [['?'], 'This list'],
    ],
  },
  {
    title: 'On the home page',
    keys: [[['↑', '↓'], 'Previous or next section']],
  },
];

export const Shortcuts = ({ onClose }: { onClose(): void }) => (
  <Sheet title="Shortcuts" onClose={onClose} lead={<Tally state="happy" size={44} />}>
    <p className="dim">Everything here works without a mouse.</p>
    <div className="keygroups">
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h3>{g.title}</h3>
          <dl className="keys">
            {g.keys.map(([caps, what]) => (
              <div key={what}>
                <dt>{caps.map((k, i) => (k === '…' ? <span key={i}>…</span> : <kbd key={i}>{k}</kbd>))}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  </Sheet>
);
