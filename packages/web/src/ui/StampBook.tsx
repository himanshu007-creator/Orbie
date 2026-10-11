import { Lock, Sparkles } from 'lucide-react';
import { STAMP_BOOK, STAMP_INFO } from '../game/tables.ts';
import { Sheet } from './Sheet.tsx';
import { Tally } from './Tally.tsx';

export function StampBook({ stamps, onClose }: { stamps: string[]; onClose(): void }) {
  const got = STAMP_BOOK.filter((s) => stamps.includes(s)).length;
  const next = STAMP_BOOK.find((s) => !stamps.includes(s));
  return (
    <Sheet
      title="Stamp Book"
      onClose={onClose}
      lead={<Tally state={got === STAMP_BOOK.length ? 'happy' : 'idle'} size={44} />}
    >
      <div className="progress" role="img" aria-label={`${got} of ${STAMP_BOOK.length} stamps collected`}>
        <span style={{ width: `${(got / STAMP_BOOK.length) * 100}%` }} />
      </div>
      <p className="dim">
        {got} of {STAMP_BOOK.length} collected. Stamps come from understanding what your assistant did, not from doing
        more of it. Hover or focus a locked stamp to see how to earn it.
      </p>
      <ul className="book">
        {STAMP_BOOK.map((s) => {
          const have = stamps.includes(s);
          const info = STAMP_INFO[s];
          return (
            <li
              key={s}
              data-have={have}
              data-next={s === next}
              tabIndex={0}
              aria-label={`${s}: ${have ? 'collected' : `locked. ${info.how} ${info.try}`}`}
            >
              <span className={have ? 'stamp-big' : 'stamp-ghost'}>{s}</span>
              {have ? (
                <small className="ok">
                  <Sparkles size={12} aria-hidden /> Collected
                </small>
              ) : (
                <small>
                  <Lock size={12} aria-hidden /> {info.how}
                </small>
              )}
              {!have && (
                <span className="tip" role="tooltip">
                  <b>{info.how}</b>
                  {info.try}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
