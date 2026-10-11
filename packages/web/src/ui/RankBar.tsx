import { rankFor } from '../game/tables.ts';

export function RankBar({ xp }: { xp: number }) {
  const { rank, next, into, span } = rankFor(xp);
  return (
    <div className="rank" title="XP rewards understanding and safety, never volume.">
      <span>
        Rank ▸ <b>{rank.name}</b>
      </span>
      <span
        className="rank-bar"
        role="progressbar"
        aria-label="Progress to next rank"
        aria-valuemin={0}
        aria-valuemax={span}
        aria-valuenow={next ? into : span}
      >
        <span style={{ transform: `scaleX(${next ? into / span : 1})` }} />
      </span>
      <span className="mono">{next ? `${xp}/${next.at} XP` : `${xp} XP · max`}</span>
    </div>
  );
}
