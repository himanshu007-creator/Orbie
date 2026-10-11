import { Ghost as GhostIcon } from 'lucide-react';
import type { ToolOut } from '@receipts/core';
import { WhyCard } from './Timeline.tsx';
import type { PanelProps } from './types.ts';

type Ghosts = ToolOut<'ghosts_scan'>['ghosts'];

export function GhostList({ ghosts, onWhy }: { ghosts: Ghosts; onWhy(name: string): void }) {
  if (!ghosts.length) return <p className="view-note">No unexplained changes. Calm night.</p>;
  return (
    <ul className="ghosts">
      {ghosts.map((g) => (
        <li key={g.id} className="ghost-card">
          <GhostIcon size={20} aria-hidden />
          <div>
            <b>{g.name}</b>
            <p>
              {g.count} change{g.count === 1 ? '' : 's'} with no known cause
              {g.cycle && (
                <>
                  {' '}
                  · every ~{g.cycle.periodMin} min <small>(confidence {g.cycle.confidence})</small>
                </>
              )}
            </p>
          </div>
          <button type="button" className="btn ghost-btn" onClick={() => onWhy(g.name)}>
            Why?
          </button>
        </li>
      ))}
    </ul>
  );
}

export function GhostsPanel({ data, call, set }: PanelProps<ToolOut<'ghosts_scan'> | ToolOut<'receipts_why'>>) {
  if ('answerability' in data)
    return (
      <section>
        <WhyCard data={data} />
        <button type="button" className="btn" onClick={() => call('ghosts_scan', {}).then(set)}>
          Back to ghosts
        </button>
      </section>
    );
  return <GhostList ghosts={data.ghosts} onWhy={(device) => call('receipts_why', { device }).then(set)} />;
}
