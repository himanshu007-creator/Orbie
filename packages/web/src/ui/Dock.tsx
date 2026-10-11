import { Mic, SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKey } from 'react';
import { createRecorder } from '../ai/stt.ts';
import { ERRORS, createListener, hush } from './voice.ts';
import { filterCommands, type Command } from './commands.ts';

export interface Chip {
  label: string;
  /** What gets sent when the chip is tapped. */
  say: string;
}

const AUTO_SEND_MS = 600;

export function Dock({
  chips,
  busy,
  draft,
  serverStt,
  onSend,
  onCommand,
  onListening,
}: {
  chips: Chip[];
  busy: boolean;
  draft?: { text: string; n: number };
  /** True when the server can transcribe, so speech goes to it instead of the browser's own recogniser. */
  serverStt: boolean;
  onSend(text: string, spoken: boolean): void;
  /** A slash command that is not just something to say: open a panel, flip a switch, go somewhere. */
  onCommand(c: Command): void;
  onListening(on: boolean): void;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [listening, setListening] = useState(false);
  const [counting, setCounting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef(0);
  const listener = useRef<ReturnType<typeof createListener | typeof createRecorder>>(undefined);
  const mic = useRef<HTMLButtonElement>(null);
  const [pick, setPick] = useState(0);
  const menu = text.startsWith('/') ? filterCommands(text) : [];
  const at = Math.min(pick, Math.max(0, menu.length - 1));

  // A case hint drops its words into the box with one tap; the user decides when to send.
  useEffect(() => {
    if (!draft) return;
    setText(draft.text);
    input.current?.focus();
  }, [draft]);

  const cancelAuto = () => (clearTimeout(timer.current), setCounting(false));
  const send = (t: string, spoken: boolean) => {
    cancelAuto();
    if (!t.trim()) return;
    setText('');
    onSend(t.trim(), spoken);
  };

  const talk = (on: boolean) => {
    const callbacks = {
      interim: setText,
      final: (t: string) => {
        setText(t);
        setCounting(true);
        timer.current = window.setTimeout(() => send(t, true), AUTO_SEND_MS);
      },
      error: (e: string) => setNote(ERRORS[e] ?? `Voice error: ${e}`),
      state: (s: 'idle' | 'listening') => {
        setListening(s === 'listening');
        onListening(s === 'listening');
      },
    };
    // Waveform ring: the recorder writes loudness into a CSS variable, so there is no React re-render per frame.
    listener.current ??= serverStt
      ? createRecorder({ ...callbacks, level: (n) => mic.current?.style.setProperty('--level', String(n)) })
      : createListener(callbacks);
    setNote('');
    // Orbie stops talking the moment you do.
    if (on) hush();
    if (on) listener.current.start();
    else listener.current.stop();
  };

  // "/" focuses the input; holding Space (with nothing typed) talks.
  useEffect(() => {
    const idle = (e: KeyboardEvent) =>
      !(e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) &&
      !e.metaKey &&
      !e.ctrlKey;
    const down = (e: KeyboardEvent) => {
      if (!idle(e)) return;
      if (e.key === '/') {
        e.preventDefault();
        setText('/');
        input.current?.focus();
      }
      if (e.key === ' ' && !e.repeat && !text) {
        e.preventDefault();
        talk(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === ' ' && idle(e) && listener.current) talk(false);
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => (removeEventListener('keydown', down), removeEventListener('keyup', up));
  });

  const run = (c: Command) => {
    setText('');
    setPick(0);
    if (c.action.kind === 'say') onSend(c.action.say, false);
    else onCommand(c);
  };
  // Up, down and Tab move through the list; Enter runs the highlighted command; Escape closes the list.
  const onKey = (e: ReactKey) => {
    if (!menu.length) return;
    if (e.key === 'ArrowDown') setPick((at + 1) % menu.length);
    else if (e.key === 'ArrowUp') setPick((at - 1 + menu.length) % menu.length);
    else if (e.key === 'Tab' && menu[at]) setText(`/${menu[at]!.name}`);
    else if (e.key === 'Enter' && menu[at]) return void (e.preventDefault(), run(menu[at]!));
    else if (e.key === 'Escape') return void setText('');
    else return;
    e.preventDefault();
  };
  const submit = (e: FormEvent) => (e.preventDefault(), menu[at] ? run(menu[at]!) : send(text, false));

  return (
    <form className="dock" data-hud onSubmit={submit} aria-label="Talk to Orbie">
      {/* Suggestions only appear when there is nothing else going on, so they never compete with typing. */}
      {menu.length > 0 && (
        <ul className="slash" role="listbox" aria-label="Commands">
          <li className="slash-head" aria-hidden>
            Commands <small>↑ ↓ to choose, Enter to run, Tab to complete</small>
          </li>
          {menu.map((c, i) => (
            <li key={c.name} role="option" aria-selected={i === at} data-on={i === at}>
              <button type="button" tabIndex={-1} onPointerEnter={() => setPick(i)} onClick={() => run(c)}>
                <c.icon size={16} aria-hidden />
                <b>/{c.name}</b>
                <span>{c.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!text && !busy && !listening && (
        <div className="chips" role="group" aria-label="Suggestions">
          {chips.map((c) => (
            <button key={c.label} type="button" className="chip" disabled={busy} onClick={() => send(c.say, false)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="dock-row">
        <button
          ref={mic}
          type="button"
          className="mic"
          aria-pressed={listening}
          aria-label="Hold to talk"
          title="Hold to talk. Chrome and Edge send audio to their speech service; Orbie never receives audio."
          onPointerDown={() => talk(true)}
          onPointerUp={() => talk(false)}
          onPointerLeave={() => listening && talk(false)}
        >
          <Mic size={20} aria-hidden />
        </button>
        <input
          ref={input}
          value={text}
          onFocus={cancelAuto}
          onKeyDown={onKey}
          onChange={(e) => (cancelAuto(), setPick(0), setText(e.target.value))}
          placeholder={listening ? 'Listening…' : 'Say or type anything. Press / for commands'}
          aria-label="Command"
          autoComplete="off"
          enterKeyHint="send"
          data-interim={listening}
        />
        <button type="submit" className="btn send" disabled={busy || !text.trim()} aria-label="Send">
          <SendHorizontal size={18} aria-hidden />
        </button>
      </div>
      {counting && <div className="countdown" aria-hidden />}
      <p className="dock-note" role="status" aria-live="polite">
        {note || (listening ? 'Listening… release to send.' : '')}
      </p>
    </form>
  );
}
