// A node:test reporter that only prints how long each test file took, its start-up included (tools/e2e.mjs --learn reads
// these lines). It counts from one result to the next, so it is right only while the files run one at a time.
import { basename } from 'node:path';

export default async function* timings(source) {
  const seconds = new Map();
  let last = performance.now();
  for await (const { type, data } of source) {
    if ((type !== 'test:pass' && type !== 'test:fail') || data.nesting || !data.file) continue;
    const now = performance.now();
    const file = basename(data.file);
    seconds.set(file, (seconds.get(file) || 0) + (now - last) / 1000);
    last = now;
  }
  for (const [file, took] of seconds) yield `browser test file ${file} took ${took.toFixed(1)} s\n`;
}
