import { mkdir, writeFile } from 'node:fs/promises';
import { runBench } from './scenarios.ts';

const { results, perf } = await runBench();

console.table(
  results.scenarios.map((s) => ({
    level: `${s.id} ${s.name}`,
    'naive agent': s.naive.passed ? 'pass' : 'FAIL',
    'with Receipts': s.receipts.passed ? 'pass' : 'FAIL',
  })),
);
console.table(results.metrics);
console.log(
  `tool latency over ${perf.calls} calls: p50 ${perf.p50Ms.toFixed(2)} ms, p95 ${perf.p95Ms.toFixed(2)} ms (budget 50 ms)`,
);

await mkdir('out', { recursive: true });
await writeFile('out/results.json', JSON.stringify(results, null, 2) + '\n');

const { naive, receipts } = results.metrics;
if (receipts.passed !== results.scenarios.length || naive.passed > results.scenarios.length - 7 || perf.p95Ms >= 50) {
  console.error(
    'bench expectations not met: Receipts must pass all, the naive agent must fail at least 7, p95 must stay under 50 ms',
  );
  process.exitCode = 1;
}
