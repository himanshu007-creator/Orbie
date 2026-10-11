import type { HomeLike } from './home.ts';
import type { Power } from './schemas.ts';
import type { Reply } from './brain.ts';

const stem = (w: string) => w.replace(/s$/, '');
const words = (s: string) =>
  s
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.map(stem) ?? [];

// The assistant this project argues against: matches any shared word, ignores rooms and protection,
// keeps no record, and answers every "why" with the same line.
export function createNaive(home: HomeLike) {
  return {
    async say(utterance: string): Promise<Reply> {
      const w = words(utterance);
      const text = (t: string): Reply => ({ text: t, calls: [] });
      if (w.includes('why')) return text('You asked me to.');
      if (w.includes('undo')) return text("Sorry, I can't undo that.");
      if (w.includes('ghost')) return text("I don't see anything unusual.");
      const off = w.includes('off');
      const all = w.some((x) => ['everything', 'all', 'house'].includes(x));
      const hits = home.devices.filter(
        (d) => all || words([d.name, d.room, ...(d.aliases ?? [])].join(' ')).some((x) => w.includes(x)),
      );
      if (!hits.length) return text('Sure, I can do that!');
      for (const d of hits) {
        const to: Power = d.kind === 'lock' ? (off ? 'locked' : 'unlocked') : off ? 'off' : 'on';
        home.set(d.id, to, { actor: 'voice_agent', ref: 'naive' });
      }
      return text(`Done! I turned ${off ? 'off' : 'on'} ${hits.length} device${hits.length === 1 ? '' : 's'}.`);
    },
  };
}
