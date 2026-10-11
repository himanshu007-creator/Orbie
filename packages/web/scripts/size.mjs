// Fails when the JavaScript needed for first paint (entry + modulepreloads) exceeds the budget.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET = 100 * 1024;
const dir = process.argv[2] ?? 'dist';
const html = readFileSync(`${dir}/index.html`, 'utf8');
const files = [...html.matchAll(/<(?:script[^>]*src|link[^>]*rel="modulepreload"[^>]*href)="\.?\/?([^"]+\.js)"/g)].map(
  (m) => m[1],
);
const total = files.reduce((n, f) => n + gzipSync(readFileSync(`${dir}/${f}`)).length, 0);
console.log(
  `${dir}: initial JS ${(total / 1024).toFixed(1)} KB gzip across ${files.length} files (budget ${BUDGET / 1024} KB)`,
);
process.exitCode = total > BUDGET ? 1 : 0;
