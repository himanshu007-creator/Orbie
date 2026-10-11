// Every cue has a synthesised version, so the app works with no audio files at all. Drop an mp3 named after the cue
// into public/audio (see SFX.md) and it replaces the synth; a missing file just falls back.
export const settings = { muted: false };

let ctx: AudioContext | undefined;
let noise: AudioBuffer | undefined;
const ac = () => (ctx ??= new AudioContext());

const out = () => {
  const g = ac().createGain();
  g.gain.value = settings.muted ? 0 : 0.25;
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

const samples = new Map<string, Promise<AudioBuffer | undefined>>();
const sample = (name: string) => {
  if (!samples.has(name))
    samples.set(
      name,
      fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`)
        .then((r) => (r.ok && r.headers.get('content-type')?.includes('audio') ? r.arrayBuffer() : Promise.reject()))
        .then((b) => ac().decodeAudioData(b))
        .catch(() => undefined),
    );
  return samples.get(name)!;
};
const play = (buf: AudioBuffer, o: { loop?: boolean; gain?: number } = {}) => {
  const src = ac().createBufferSource();
  const g = ac().createGain();
  src.buffer = buf;
  src.loop = !!o.loop;
  g.gain.value = (settings.muted ? 0 : 1) * (o.gain ?? 1);
  src.connect(g).connect(ac().destination);
  src.start();
  return { src, g };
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

// A quiet looping score. It starts on the first gesture and follows the mute switch.
let score: ReturnType<typeof play> | undefined;
export const music = {
  async start() {
    if (score) return;
    try {
      const buf = await sample('music');
      if (buf && !score) score = play(buf, { loop: true, gain: 0.35 });
    } catch {
      /* audio is decoration */
    }
  },
  mute(muted: boolean) {
    if (score) score.g.gain.value = muted ? 0 : 0.35;
  },
};
export type Cue = keyof typeof sfx;
