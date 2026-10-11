import type { ListenerCallbacks } from '../ui/voice.ts';

export interface RecorderCallbacks extends ListenerCallbacks {
  /** 0 to 1 loudness, about 60 times a second, for the waveform ring and Tally's eyes. */
  level(n: number): void;
}

// Safari records audio/mp4; Chrome and Firefox record webm. The server names the upload accordingly.
const MIMES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
const MIN_BYTES = 1500;

/** Same shape as the Web Speech listener, but audio goes to our server, which forwards it to the speech-to-text provider. */
export function createRecorder(cb: RecorderCallbacks) {
  let recorder: MediaRecorder | undefined;
  const supported = !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  async function start() {
    speechSynthesis.cancel(); // duck the assistant while the user talks
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return cb.error('not-allowed');
    }
    const mimeType = MIMES.find((m) => MediaRecorder.isTypeSupported(m));
    const chunks: Blob[] = [];
    const rec = (recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined));

    // The same stream feeds an analyser; one rAF loop turns it into a loudness number.
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    let raf = 0;
    const loop = () => {
      analyser.getByteTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / samples.length);
      cb.level(Math.min(1, rms * 4));
      raf = requestAnimationFrame(loop);
    };
    loop();

    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      cancelAnimationFrame(raf);
      cb.level(0);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      cb.state('idle');
      const blob = new Blob(chunks, { type: rec.mimeType });
      if (blob.size < MIN_BYTES) return cb.error('no-speech');
      cb.interim('…');
      try {
        const res = await fetch('/api/stt', {
          method: 'POST',
          headers: { 'content-type': rec.mimeType.split(';')[0]! },
          body: blob,
        });
        const { text } = (await res.json()) as { text?: string };
        if (!res.ok || !text?.trim()) return cb.error(res.ok ? 'no-speech' : 'stt-failed');
        cb.final(text.trim());
      } catch {
        cb.error('stt-failed');
      }
    };
    rec.start();
    cb.state('listening');
  }

  return {
    supported,
    start: () => void start(),
    stop: () => recorder?.state === 'recording' && recorder.stop(),
  };
}
