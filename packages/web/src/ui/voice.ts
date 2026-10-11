export interface ListenerCallbacks {
  interim(t: string): void;
  final(t: string): void;
  error(e: string): void;
  state(s: 'idle' | 'listening'): void;
}

// Free, built-in Web Speech. In Chrome the browser vendor's service transcribes, so the credits dialog says so.
export function createListener(cb: ListenerCallbacks) {
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) return { supported: false as const, start: () => cb.error('unsupported'), stop() {} };
  const r = new Ctor();
  Object.assign(r, { lang: 'en-US', interimResults: true, continuous: false, maxAlternatives: 1 });
  r.onstart = () => cb.state('listening');
  r.onend = () => cb.state('idle');
  r.onerror = (e) => cb.error(e.error);
  r.onresult = (e) => {
    const parts = Array.from(e.results, (x) => ({ final: x.isFinal, text: x[0]!.transcript }));
    const final = parts
      .filter((p) => p.final)
      .map((p) => p.text)
      .join(' ')
      .trim();
    if (final) cb.final(final);
    else cb.interim(parts.map((p) => p.text).join(' '));
  };
  return {
    supported: true as const,
    start: () => {
      speechSynthesis.cancel(); // duck the assistant while the user talks
      try {
        r.start();
      } catch {
        /* already started */
      }
    },
    stop: () => r.stop(),
  };
}

export const speak = (text: string) => {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.05;
  u.voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('en') && v.localService) ?? null;
  speechSynthesis.speak(u);
};

export const ERRORS: Record<string, string> = {
  'not-allowed': 'Mic is blocked. Type instead, or allow it in the address bar.',
  'no-speech': "Didn't catch that, try again.",
  'stt-failed': 'The speech service did not answer. Type instead, or try again.',
  unsupported: 'This browser has no speech recognition (Firefox). Typing works everywhere.',
};
