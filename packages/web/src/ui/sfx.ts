// Every cue has a synthesised version, so the app works with no audio files at all. Drop an mp3 named after the cue
// into public/audio (see SFX.md) and it replaces the synth; a missing file just falls back.
import { createStore } from '../state/store.ts';

const MUTE_KEY = 'receipts.muted';
const readMuted = () => {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
};

/** What the person chose (`muted`), whether the browser is still holding sound back until a click (`blocked`). */
export const sound = createStore({ muted: readMuted(), blocked: true });
/** Calm mode also silences everything, whatever the mute switch says. */
export const settings = { calm: false };
const silent = () => sound.get().muted || settings.calm;
const MUSIC_GAIN = 0.4;
let score: HTMLAudioElement | undefined;

export const setMuted = (muted: boolean) => {
  sound.set({ muted });
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* the choice just will not be remembered */
  }
  applyMute();
};
export const toggleMuted = () => setMuted(!sound.get().muted);
export const applyMute = () => {
  if (score) score.muted = silent();
};

let ctx: AudioContext | undefined;
let noise: AudioBuffer | undefined;
const ac = () => (ctx ??= new AudioContext());

const out = () => {
  const g = ac().createGain();
  g.gain.value = silent() ? 0 : 0.25;
  g.connect(ac().destination);
  return g;
};

function tone(freq: number, dur: number, o: { type?: OscillatorType; to?: number; gain?: number; at?: number } = {}) {
  const c = ac(),
    t = c.currentTime + (o.at ?? 0),
    osc = c.createOscillator(),
    g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(o.to ?? freq, t + dur);
  g.gain.setValueAtTime(o.gain ?? 0.4, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out());
  osc.start(t);
  osc.stop(t + dur);
}

const noiseBuffer = (c: AudioContext) => {
  if (!noise) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.03), c.sampleRate);
    noise.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1));
  }
  return noise;
};

function tick(at: number) {
  const c = ac();
  const src = c.createBufferSource(),
    band = c.createBiquadFilter(),
    g = c.createGain(),
    t = c.currentTime + at;
  band.type = 'bandpass';
  band.frequency.value = 2500;
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  src.buffer = noiseBuffer(c);
  src.connect(band).connect(g).connect(out());
  src.start(t);
}

// WAV has no decoder delay, so short cues start on the first sample; mp3 is accepted too.
const FORMATS = ['wav', 'mp3'] as const;
const samples = new Map<string, Promise<AudioBuffer | undefined>>();
const fetchSample = async (name: string) => {
  for (const ext of FORMATS) {
    const r = await fetch(`${import.meta.env.BASE_URL}audio/sfx/${name}.${ext}`).catch(() => undefined);
    // A static host answers a missing file with its HTML page, so the type has to be checked too.
    if (r?.ok && r.headers.get('content-type')?.match(/audio|ogg|wav|mpeg/))
      return ac().decodeAudioData(await r.arrayBuffer());
  }
};
const sample = (name: string) => {
  if (!samples.has(name))
    samples.set(
      name,
      fetchSample(name).catch(() => undefined),
    );
  return samples.get(name)!;
};
/** Fetches and decodes every cue ahead of time, so the first tap plays with no delay. */
export const preload = () => void Promise.all(Object.keys(sfx).map(sample));
const play = (buf: AudioBuffer) => {
  const src = ac().createBufferSource();
  const g = ac().createGain();
  src.buffer = buf;
  g.gain.value = silent() ? 0 : 1;
  src.connect(g).connect(ac().destination);
  src.start();
};

// Each cue is wrapped so a blocked AudioContext (no gesture yet) can never break the UI.
const safe = (name: string, f: () => void) => () => {
  try {
    void sample(name).then((buf) => (buf ? play(buf) : f()));
  } catch {
    /* audio is decoration */
  }
};

export const sfx = {
  tap: safe('tap', () => tone(880, 0.05, { to: 660 })),
  print: safe('print', () => {
    for (let i = 0; i < 8; i++) tick(i * 0.06);
  }),
  stamp: safe('stamp', () => {
    tone(110, 0.14, { to: 48, gain: 0.8 });
    tick(0);
  }),
  ding: safe('ding', () => {
    tone(659, 0.12, { type: 'triangle' });
    tone(988, 0.2, { type: 'triangle', at: 0.1 });
  }),
  ghost: safe('ghost', () => {
    tone(220, 0.6, { gain: 0.25 });
    tone(223, 0.6, { gain: 0.25 });
  }),
  levelUp: safe('levelUp', () =>
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', at: i * 0.09 })),
  ),
  // A soft rush for camera flights: filtered noise that sweeps upward.
  whoosh: safe('whoosh', () => {
    const c = ac();
    const src = c.createBufferSource();
    const sweep = c.createBiquadFilter();
    const g = c.createGain();
    const t = c.currentTime;
    src.buffer = noiseBuffer(c);
    src.loop = true;
    sweep.type = 'bandpass';
    sweep.frequency.setValueAtTime(400, t);
    sweep.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    src.connect(sweep).connect(g).connect(out());
    src.start(t);
    src.stop(t + 0.4);
  }),
  pop: safe('pop', () => tone(520, 0.09, { to: 1400, gain: 0.5 })),
  error: safe('error', () => {
    tone(196, 0.1, { gain: 0.3 });
    tone(165, 0.14, { gain: 0.3, at: 0.12 });
  }),
  // A badge or level unlocks: a rising arpeggio with a sparkle on top.
  achievement: safe('achievement', () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { type: 'triangle', at: i * 0.08 }));
    [2093, 2637, 3136].forEach((f, i) => tone(f, 0.12, { gain: 0.15, at: 0.4 + i * 0.07 }));
  }),
  undo: safe('undo', () => tone(660, 0.12, { to: 330, type: 'triangle' })),
  confirm: safe('confirm', () => {
    tone(440, 0.08, { type: 'triangle' });
    tone(660, 0.12, { type: 'triangle', at: 0.07 });
  }),
  micOn: safe('micOn', () => tone(600, 0.08, { to: 900 })),
  micOff: safe('micOff', () => tone(900, 0.08, { to: 600 })),
  toast: safe('toast', () => tone(740, 0.07, { gain: 0.25 })),
};

export type Cue = keyof typeof sfx;

// The score loops quietly under everything, on the landing page and in the app. It streams through an <audio>
// element, so a 110-second track costs no decode time and almost no memory. Browsers refuse to start sound before the
// first click or key, so the first gesture retries.
export const music = {
  async start() {
    try {
      if (!score) {
        const ogg = new Audio().canPlayType('audio/ogg; codecs=opus') !== '';
        score = Object.assign(new Audio(`${import.meta.env.BASE_URL}audio/music/music.${ogg ? 'ogg' : 'mp3'}`), {
          loop: true,
          volume: MUSIC_GAIN,
          preload: 'auto',
        });
        applyMute();
      }
      await score.play();
      sound.set({ blocked: false });
    } catch {
      /* blocked until a gesture, or the file is missing: both are fine */
    }
  },
};

/** Called on the first gesture: lets the browser start sound and loads every cue ahead of time. */
export const unlock = () => {
  try {
    void ac()
      .resume()
      .then(() => sound.set({ blocked: false }));
  } catch {
    /* audio is decoration */
  }
  preload();
  void music.start();
};
