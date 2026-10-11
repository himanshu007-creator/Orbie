// Seeded so the bench and the demo replay identical timelines.
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const flip = (home, id) => (home.state.get(id) === 'on' ? 'off' : 'on');
export function hourlyPhantom(home, clock, id, random = rng(7)) {
  for (let i = 0; i < 8; i++) {
    if (i) clock.advance((60 + (random() * 4 - 2)) * 60_000);
    home.set(id, flip(home, id), { actor: 'unknown' });
  }
}
export const automation = (home, id, ref) => home.set(id, flip(home, id), { actor: 'automation', ref });
export const manual = (home, id) => home.set(id, flip(home, id), { actor: 'manual' });
