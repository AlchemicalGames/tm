// Milestone gate helper: every map in <maps> must load in TM1 and save back as v63 would save it.
//   node tools/roundtrip-check.mjs <maps folder> <v63 goldens folder> [folder to write TM1 saves into]
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkRoundtrip } from '../tests/helpers/roundtrip.mjs';

const [mapsDir, goldenDir, outDir] = process.argv.slice(2);
if (!mapsDir || !goldenDir) {
  console.error('Usage: node tools/roundtrip-check.mjs <maps folder> <v63 goldens folder> [output folder]');
  process.exit(2);
}
if (outDir) await mkdir(outDir, { recursive: true });

let failures = 0;
const names = (await readdir(mapsDir)).filter((name) => name.endsWith('.json')).sort();
for (const name of names) {
  const original = await readFile(join(mapsDir, name), 'utf8');
  const golden = await readFile(join(goldenDir, name), 'utf8');
  const result = checkRoundtrip(original, golden);
  const dropped = Object.values(result.report.droppedObjects).reduce((sum, n) => sum + n, 0);
  const passed = result.sameData && result.stable;
  if (!passed) failures++;
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name.padEnd(46)} same data: ${result.sameData ? 'yes' : 'NO '}`
    + `  same bytes: ${result.sameBytes ? 'yes' : 'no '}  stable: ${result.stable ? 'yes' : 'NO '}`
    + `  v63 file unchanged by v63: ${result.unchangedFromFile ? 'yes' : 'no '}  dropped: ${dropped}`);
  if (outDir) await writeFile(join(outDir, name), result.saved);
}
console.log(`${names.length - failures}/${names.length} maps load and save back identically`);
if (failures) process.exitCode = 1;
