import type { Receipt, ToolOut } from '@receipts/core';
import { WHO, hhmm, nameOf, stampFor } from './format.ts';
import { Stamp } from './Stamp.tsx';
import type { PanelProps } from './types.ts';

type Chain = ToolOut<'receipts_timeline'>['chain'];

export function ChainBadge({ chain }: { chain: Chain }) {
  return (
    <p className="chain" data-ok={chain.ok}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
        <path
          d="M5 12l5 5 9-10"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {chain.ok
        ? `Chain verified · ${chain.count} receipt${chain.count === 1 ? '' : 's'}`
        : `Chain broken at receipt ${chain.at}`}
    </p>
  );
}

export function TimelineList({ receipts }: { receipts: Receipt[] }) {
  if (!receipts.length) return <p className="view-note">Nothing recorded yet.</p>;
  return (
    <ol className="timeline">
      {receipts.map((r) => (
        <li key={r.id}>
          <span className="mono">{hhmm(r.ts)}</span>
          <span>
            {WHO[r.actor]}: {r.changes.map((c) => `${nameOf(c.id)} ${c.from}→${c.to}`).join(', ') || r.kind}
          </span>
          <Stamp kind={stampFor(r)} delay={0} />
        </li>
      ))}
    </ol>
  );
}

export function WhyCard({ data }: { data: ToolOut<'receipts_why'> }) {
  const kind =
    data.answerability === 'unknown'
      ? 'UNEXPLAINED'
      : data.answerability === 'no_activity'
        ? 'NO RECORD'
        : data.answerability === 'partial'
          ? 'PARTIAL'
          : 'VERIFIED';
  return (
    <article className="paper" aria-label={`Why: ${data.answerability}`}>
      <header className="paper-head">
        <b>WHY · {nameOf(data.device_id)}</b>
      </header>
      <p className="paper-lead">{data.speakable}</p>
      <ul className="facts">
        {data.facts.map((f) => (
          <li key={f} className="mono">
            {f}
          </li>
        ))}
      </ul>
      {data.cycle && (
        <p className="paper-note">
          Cycle: about every {data.cycle.periodMin} min (confidence {data.cycle.confidence}).
        </p>
      )}
      <Stamp kind={kind} />
    </article>
  );
}

export function TimelinePanel({ data, call, set }: PanelProps<ToolOut<'receipts_why'> | ToolOut<'receipts_timeline'>>) {
  return (
    <section>
      {'answerability' in data ? (
        <WhyCard data={data} />
      ) : (
        <>
          <ChainBadge chain={data.chain} />
          <TimelineList receipts={data.receipts} />
        </>
      )}
      <button type="button" className="btn" onClick={() => call('receipts_timeline', {}).then(set)}>
        {'answerability' in data ? 'Show full timeline' : 'Refresh'}
      </button>
    </section>
  );
}
