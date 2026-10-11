import { Hand } from 'lucide-react';
import type { Receipt, ToolOut } from '@receipts/core';
import { EVIDENCE, WHO, hhmm, nameOf, stampFor } from './format.ts';
import { Stamp } from './Stamp.tsx';
import type { PanelProps } from './types.ts';

// The barcode is the hash itself: each hex digit sets a bar width, so a changed receipt looks different.
function Barcode({ hash }: { hash: string }) {
  let x = 0;
  const bars = [...hash.slice(0, 32)].map((c) => {
    const w = 1 + (parseInt(c, 16) % 4);
    const bar = <rect key={x} x={x} y={0} width={w} height={22} />;
    x += w + 1;
    return bar;
  });
  return (
    <svg
      viewBox={`0 0 ${x} 22`}
      className="barcode"
      role="img"
      aria-label={`Hash ${hash.slice(0, 12)}`}
      preserveAspectRatio="none"
    >
      {bars}
    </svg>
  );
}

export function ReceiptCard({
  r,
  fresh,
  chainOk,
  names = nameOf,
}: {
  r: Receipt;
  fresh?: boolean;
  chainOk?: boolean;
  names?: (id: string) => string;
}) {
  const fenced = r.excluded.filter((x) => x.reason === 'protected');
  const skipped = r.excluded.length - fenced.length;
  const stamp = stampFor(r);
  const rows = r.changes.length + fenced.length;
  return (
    <div className="receipt-wrap" data-fresh={fresh}>
      <article className={`paper ${fresh ? 'receipt' : ''}`} aria-label={`Receipt ${r.id}: ${stamp.toLowerCase()}`}>
        <header className="paper-head">
          <b>
            RECEIPT #{r.id}
            {chainOk && (
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                className="chain tick"
                role="img"
                aria-label="Chain verified"
              >
                <path
                  d="M5 12l5 5 9-10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </b>
          <span>{hhmm(r.ts)} UTC</span>
        </header>
        <ul className="paper-rows">
          {r.changes.map((c, i) => (
            <li key={c.id} className={fresh ? 'row' : ''} style={{ ['--i' as string]: i }}>
              <span>{names(c.id)}</span>
              <span className="mono">
                {c.from} → {c.to}
              </span>
            </li>
          ))}
          {fenced.map((x, i) => (
            <li
              key={x.id}
              className={`fenced ${fresh ? 'row' : ''}`}
              style={{ ['--i' as string]: r.changes.length + i }}
            >
              <span>
                <Hand size={14} aria-hidden /> {names(x.id)}
              </span>
              <span className="mono">FENCED · protected</span>
            </li>
          ))}
          {!rows && (
            <li>
              <span>{r.ref ?? 'No changes'}</span>
            </li>
          )}
        </ul>
        {skipped > 0 && (
          <p className="paper-note">
            {skipped} other device{skipped === 1 ? '' : 's'} skipped (other rooms or not lights).
          </p>
        )}
        {r.dry && (
          <p className="paper-note">
            Preview mode: this is what would have happened. Nothing was changed, so there is nothing to undo.
          </p>
        )}
        <p className="paper-note">
          {WHO[r.actor]} · evidence <abbr title={EVIDENCE[r.evidence]}>{r.evidence}</abbr>
          {r.utterance && <> · “{r.utterance}”</>}
        </p>
        <Barcode hash={r.hash} />
        <Stamp kind={stamp} />
      </article>
    </div>
  );
}

export function ReceiptPanel({ data, call, set }: PanelProps<ToolOut<'home_act'> | ToolOut<'receipts_undo'>>) {
  const r = data.receipt;
  return (
    <section>
      {r ? <ReceiptCard r={r} /> : <p className="view-note">{data.speakable}</p>}
      {r?.kind === 'action' && (
        <button type="button" className="btn" onClick={() => call('receipts_undo', { receipt_id: r.id }).then(set)}>
          Undo
        </button>
      )}
    </section>
  );
}
