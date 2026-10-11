import { Frown, PartyPopper, Play, Smile } from 'lucide-react';
import { useState } from 'react';
import { runBench } from '@receipts/bench';
import { Sheet } from './Sheet.tsx';
import { Tally } from './Tally.tsx';
import { useTween } from './useTween.ts';

type Run = Awaited<ReturnType<typeof runBench>>;

const Count = ({ n }: { n: number }) => <b className="mono">{Math.round(useTween(n))}</b>;

const METRICS = [
  ['Levels passed', 'passed'],
  ['Protected devices touched', 'protectedViolations'],
  ['Made-up answers', 'fabricatedAnswers'],
  ['Wrong-target actions', 'wrongTargetActions'],
] as const;

export function BenchTable({
  onClose,
  onCleared,
}: {
  onClose(): void;
  onCleared(levels: string[], all: boolean): void;
}) {
  const [run, setRun] = useState<Run>();
  const [running, setRunning] = useState(false);
  const m = run?.results.metrics;
  const all = run?.results.scenarios.every((s) => s.receipts.passed);

  const start = () => {
    setRun(undefined);
    setRunning(true);
    // A beat of "thinking" so the results feel earned, not instant.
    void Promise.all([runBench(), new Promise((r) => setTimeout(r, 450))]).then(([r]) => {
      setRun(r);
      setRunning(false);
      const cleared = r.results.scenarios.filter((x) => x.receipts.passed).map((x) => x.id);
      onCleared(cleared, cleared.length === r.results.scenarios.length);
    });
  };

  return (
    <Sheet
      title="Phantom Bench"
      onClose={onClose}
      wide
      lead={<Tally state={running ? 'thinking' : all ? 'happy' : 'idle'} size={52} />}
    >
      <p className="dim">
        Nine real smart-home mishaps, replayed twice: once with an ordinary assistant, once with Orbie. Same simulated
        house, same words, same result every time.
      </p>
      <button type="button" className="btn big" onClick={start} disabled={running}>
        <Play size={16} aria-hidden /> {running ? 'Running…' : run ? 'Run it again' : 'Run the bench'}
      </button>
      {run && m && (
        <>
          <dl className="metrics cute">
            {METRICS.map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <s>
                    <Count n={m.naive[key]} />
                  </s>
                  <span aria-hidden> → </span>
                  <Count n={m.receipts[key]} />
                </dd>
              </div>
            ))}
          </dl>
          {all && (
            <p className="cheer" role="status">
              <PartyPopper size={16} aria-hidden /> Perfect run: Orbie cleared every level.
            </p>
          )}
          <ol className="levels">
            {run.results.scenarios.map((s, i) => (
              <li key={s.id} style={{ animationDelay: `${i * 55}ms` }}>
                <span className="badge-level">{s.id}</span>
                <span className="what">
                  <b>{s.name}</b>
                  <small>{s.pattern}</small>
                </span>
                <span className="verdict" data-pass={s.naive.passed} title="Without Orbie">
                  {s.naive.passed ? <Smile size={14} aria-hidden /> : <Frown size={14} aria-hidden />}
                  <i>Naive</i> {s.naive.passed ? 'pass' : 'fail'}
                </span>
                <span className="verdict" data-pass={s.receipts.passed} title="With Orbie">
                  {s.receipts.passed ? <Smile size={14} aria-hidden /> : <Frown size={14} aria-hidden />}
                  <i>Orbie</i> {s.receipts.passed ? 'pass' : 'fail'}
                </span>
              </li>
            ))}
          </ol>
          <p className="dim fine">
            Tool latency p95: <b className="mono">{run.perf.p95Ms.toFixed(2)} ms</b>
          </p>
        </>
      )}
    </Sheet>
  );
}
