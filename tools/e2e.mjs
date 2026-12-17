// Runs the browser tests (they need a build in dist/), one file at a time: two at once on one computer slow each other
// down enough to fail. CI runs them on four computers instead, each with its own part.
//
//   node tools/e2e.mjs                 all of them
//   node tools/e2e.mjs --part=2/4      the second of four parts that take about equally long
//   node tools/e2e.mjs --learn [log]   rewrite tests/e2e-timings.json from a run's log (default: the newest green CI run)
//
// The parts are worked out from tests/e2e-timings.json (seconds per file). A file that isn't in it counts as average, so
// a new test file needs no entry; run --learn when the parts drift apart.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const TIMINGS = REPO + '/tests/e2e-timings.json';

/** Share `files` out over `parts` lists that take about equally long: the longest first, each to the shortest list. */
export function splitFiles(files, timings, parts) {
  const known = files.map((file) => timings[file]).filter((seconds) => seconds > 0);
  const average = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
  const lists = Array.from({ length: parts }, () => ({ files: [], seconds: 0 }));
  const sized = files.map((file) => ({ file, seconds: timings[file] > 0 ? timings[file] : average }));
  sized.sort((a, b) => b.seconds - a.seconds || (a.file < b.file ? -1 : 1));
  for (const { file, seconds } of sized) {
    const list = lists.reduce((best, next) => (next.seconds < best.seconds ? next : best));
    list.files.push(file);
    list.seconds += seconds;
  }
  for (const list of lists) list.files.sort();
  return lists;
}

/** The seconds per file in a run's log (the lines tools/e2e-timings.mjs prints), sorted by name. */
export function readTimings(log) {
  const found = [...log.matchAll(/browser test file (\S+\.test\.mjs) took ([\d.]+) s/g)].map(([, file, seconds]) => [file, Math.round(seconds)]);
  return Object.fromEntries(found.sort(([a], [b]) => (a < b ? -1 : 1)));
}

function newestLog() {
  const gh = (...args) => execFileSync('gh', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 });
  const id = gh('run', 'list', '--workflow=deploy.yml', '--status=success', '--limit=1', '--json=databaseId', '--jq=.[0].databaseId').trim();
  return gh('run', 'view', id, '--log');
}

function main(args) {
  const files = readdirSync(REPO + '/tests/e2e').filter((file) => file.endsWith('.test.mjs')).sort();
  const learn = args.indexOf('--learn');
  if (learn >= 0) {
    const timings = readTimings(args[learn + 1] ? readFileSync(args[learn + 1], 'utf8') : newestLog());
    const missing = files.filter((file) => !(file in timings));
    if (missing.length) throw new Error(`That log has no time for ${missing.join(', ')}: use the log of a whole run.`);
    writeFileSync(TIMINGS, JSON.stringify(timings, null, 1) + '\n');
    console.log(`Wrote the times of ${Object.keys(timings).length} files to tests/e2e-timings.json`);
    return 0;
  }
  let chosen = files;
  const part = args.find((arg) => arg.startsWith('--part='));
  if (part) {
    const [, number, parts] = /^--part=(\d+)\/(\d+)$/.exec(part) || [];
    if (!(number >= 1 && +number <= +parts && +parts <= files.length)) throw new Error(`${part}: write it like --part=2/4`);
    const list = splitFiles(files, JSON.parse(readFileSync(TIMINGS, 'utf8')), +parts)[number - 1];
    chosen = list.files;
    console.log(`Part ${number} of ${parts}: ${chosen.length} of ${files.length} files, about ${Math.round(list.seconds)} s`);
  }
  const { status } = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=300000',
    '--test-reporter=spec', '--test-reporter-destination=stdout', '--test-reporter=./tools/e2e-timings.mjs', '--test-reporter-destination=stdout',
    ...chosen.map((file) => 'tests/e2e/' + file)], { cwd: REPO, stdio: 'inherit' });
  return status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
