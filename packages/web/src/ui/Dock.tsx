import { Mic, SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ERRORS, createListener } from './voice.ts';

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
  onSend,
  onListening,
}: {
  chips: Chip[];
  busy: boolean;
  draft?: { text: string; n: number };
  onSend(text: string, spoken: boolean): void;
  onListening(on: boolean): void;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [listening, setListening] = useState(false);
  const [counting, setCounting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef(0);
  const listener = useRef<ReturnType<typeof createListener>>(undefined);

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
    listener.current ??= createListener({
      interim: setText,
      final: (t) => {
        setText(t);
        setCounting(true);
        timer.current = window.setTimeout(() => send(t, true), AUTO_SEND_MS);
      },
      error: (e) => setNote(ERRORS[e] ?? `Voice error: ${e}`),
      state: (s) => (setListening(s === 'listening'), onListening(s === 'listening')),
    });
    setNote('');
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

  const submit = (e: FormEvent) => (e.preventDefault(), send(text, false));

  return (
    <form className="dock" onSubmit={submit} aria-label="Talk to Tally">
      <div className="chips" role="group" aria-label="Suggestions">
        {chips.map((c) => (
          <button key={c.label} type="button" className="chip" disabled={busy} onClick={() => send(c.say, false)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="dock-row">
        <button
          type="button"
          className="mic"
          aria-pressed={listening}
          aria-label="Hold to talk"
          title="Hold to talk. Chrome and Edge send audio to their speech service; Receipts never receives audio."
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
          onChange={(e) => (cancelAuto(), setText(e.target.value))}
          placeholder={listening ? 'Listening…' : 'Type a command, or press / '}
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
