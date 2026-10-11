import { describe, expect, it } from 'vitest';
import { runBench } from './scenarios.ts';

describe('phantom bench', () => {
  it('has Receipts pass all 9 levels while the naive agent fails at least 7', async () => {
    const { results, perf } = await runBench();
    expect(results.scenarios).toHaveLength(9);
    expect(results.metrics.receipts.passed).toBe(9);
    expect(results.metrics.naive.passed).toBeLessThanOrEqual(2);
    expect(results.metrics.receipts).toMatchObject({
      protectedViolations: 0,
      fabricatedAnswers: 0,
      wrongTargetActions: 0,
    });
    expect(perf.calls).toBe(1000);
    expect(perf.p95Ms).toBeLessThan(50);
  });

  it('is reproducible', async () => {
    const [a, b, c] = [await runBench(), await runBench(), await runBench()];
    expect(JSON.stringify(b.results)).toBe(JSON.stringify(a.results));
    expect(JSON.stringify(c.results)).toBe(JSON.stringify(a.results));
  });
});
