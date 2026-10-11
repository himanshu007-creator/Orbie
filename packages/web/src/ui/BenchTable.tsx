import { Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { runBench } from '@receipts/bench';

type Run = Awaited<ReturnType<typeof runBench>>;

// Eased count-up: one rAF loop, no re-render per frame beyond the number itself.
function useTween(target: number, ms = 600) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min((t - t0) / ms, 1);
      setV(target * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

const Count = ({ n }: { n: number }) => <b className="mono">{Math.round(useTween(n))}</b>;

export function BenchTable({
  onClose,
  onCleared,
}: {
  onClose(): void;
  onCleared(levels: string[], all: boolean): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [run, setRun] = useState<Run>();
  useEffect(() => dialog.current?.showModal(), []);
  const m = run?.results.metrics;

  return (
    <dialog ref={dialog} className="sheet wide" onClose={onClose} aria-label="Phantom Bench">
      <button type="button" className="btn quiet close" onClick={() => dialog.current?.close()} aria-label="Close">
        <X size={18} />
      </button>
      <h2>Phantom Bench</h2>
      <p className="dim">
        Nine publicly reported smart-home failures, replayed against a naive assistant and the same assistant with
        Receipts. Seeded and deterministic.
      </p>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setRun(undefined);
          void runBench().then((r) => {
            setRun(r);
            const cleared = r.results.scenarios.filter((x) => x.receipts.passed).map((x) => x.id);
            onCleared(cleared, cleared.length === r.results.scenarios.length);
          });
        }}
      >
        <Play size={16} aria-hidden /> Run the bench
      </button>
      {run && m && (
        <>
          <table className="bench">
            <thead>
              <tr>
                <th>Level</th>
                <th>Naive</th>
                <th>With Receipts</th>
              </tr>
            </thead>
            <tbody>
              {run.results.scenarios.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.id}</b> {s.name}
                    <small>{s.pattern}</small>
                  </td>
                  <td data-pass={s.naive.passed}>{s.naive.passed ? '✓ pass' : '✗ fail'}</td>
                  <td data-pass={s.receipts.passed}>{s.receipts.passed ? '✓ pass' : '✗ fail'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="metrics">
            {(
              [
                ['Levels passed', 'passed'],
                ['Protected-device violations', 'protectedViolations'],
                ['Fabricated answers', 'fabricatedAnswers'],
                ['Wrong-target actions', 'wrongTargetActions'],
              ] as const
            ).map(([label, key]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <Count n={m.naive[key]} /> → <Count n={m.receipts[key]} />
                </dd>
              </div>
            ))}
            <div>
              <dt>Tool latency p95</dt>
              <dd>
                <b className="mono">{run.perf.p95Ms.toFixed(2)} ms</b>
              </dd>
            </div>
          </dl>
        </>
      )}
    </dialog>
  );
}
