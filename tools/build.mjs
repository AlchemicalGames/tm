// Builds the site into dist/ (or one self-contained page into dist-single/ with --single).
//
//   node tools/build.mjs            pages + shared bundles with content-hashed names, version.json, size budgets
//   node tools/build.mjs --single   dist-single/index.html: every page in one file (the backup copy)
//
// The build is deterministic: the same source always gives the same files and the same build id,
// so the live site can be compared with a local build.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const TARGET = ['es2022'];
const MAIN = process.argv[1] === fileURLToPath(import.meta.url); // tools/dev.mjs imports the parts below

// page file -> its script entry. `budgetKB` is checked against the script each page loads up front; what a page downloads in
// all to get going is measured in the browser against its budget by tests/e2e/budgets.test.mjs (TM0.7).
export const PAGES = {
  'index.html': { entry: 'start', source: 'src/apps/start/main.js' },
  'editor.html': { entry: 'editor', source: 'src/apps/editor/main.js', ownStyle: true },
  'table.html': { entry: 'table', source: 'src/apps/table/main.js', budgetKB: 600, ownStyle: true, tileWorker: true },
  'tv.html': { entry: 'tv', source: 'src/apps/tv/main.js', ownStyle: true, tileWorker: true },
  'lab.html': { entry: 'lab', source: 'src/apps/lab/main.js', ownStyle: true }, // TM1.0.7: the Lab (animations and tiles on a test grid)
  'bestiary.html': { entry: 'bestiary', source: 'src/apps/bestiary/main.js' }, // TM1.15.0: every monster with its stat block
  'campaigns.html': { entry: 'campaigns', source: 'src/apps/campaigns/main.js' }, // TM1.22.0: campaigns (party, NPCs, map in progress, journal)
  'rules.html': { entry: 'rules', source: 'src/apps/rules/main.js' }, // TM1.21.0: the Rules page (the SRD, the DM's books when connected)
  'armoury.html': { entry: 'armoury', source: 'src/apps/armoury/main.js' }, // TM1.20.0: weapons, armour, items and magic items
  'play.html': { entry: 'player', source: 'src/apps/player/main.js', budgetKB: 350, ownStyle: true, tileWorker: true },
};
export const STYLE_SOURCE = 'src/ui/base.css';
export const TILE_WORKER = 'src/viewer/tile-worker.js';

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const toPosix = (path) => path.split('\\').join('/');

async function appVersion() {
  const source = await readFile(join(REPO, 'src/core/version.js'), 'utf8');
  return /APP_VERSION = '([^']+)'/.exec(source)[1];
}

async function listFiles(folder, base = folder) {
  const found = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) found.push(...await listFiles(path, base));
    else found.push(toPosix(relative(base, path)));
  }
  return found.sort();
}

/** Everything a page's entry script loads up front: the entry plus the chunks it imports statically. */
function staticDownloads(metafile, entryOutput) {
  const seen = new Set();
  const visit = (output) => {
    if (seen.has(output)) return;
    seen.add(output);
    for (const imported of metafile.outputs[output].imports) {
      if (imported.kind === 'import-statement') visit(imported.path);
    }
  };
  visit(entryOutput);
  return [...seen];
}

/** What esbuild needs to turn the pages' scripts into files (the live build and `npm run dev` share it). */
export const siteScripts = {
  // TM0.7.2: the tile worker is its own entry (pages that use it find its file name in a meta tag)
  entryPoints: { ...Object.fromEntries(Object.values(PAGES).map((page) => [page.entry, page.source])), 'tile-worker': TILE_WORKER },
  bundle: true,
  format: 'esm',
  splitting: true,
  target: TARGET,
  chunkNames: 'shared-[hash]',
  loader: { '.woff2': 'file', '.webp': 'file', '.mp3': 'file' }, // fonts (and the start page's picture, TM0.9) are separate files beside the scripts
  assetNames: '[name]-[hash]',
  legalComments: 'none',
};

/** A page with its source addresses swapped for the built files' (`script`, `style`, `worker`: addresses from the page). */
export function builtPage(html, pageFile, page, { script, style, worker }) {
  const scriptTag = `./${page.source}`;
  // a page with its own stylesheet (the editor and the table, whose look is moved from v63) does not load the shared one
  if (!html.includes(scriptTag) || (!page.ownStyle && !html.includes(`./${STYLE_SOURCE}`))) {
    throw new Error(`${pageFile} does not load ${scriptTag} and ./${STYLE_SOURCE}`);
  }
  const built = html.replace(scriptTag, script).replace(`./${STYLE_SOURCE}`, style);
  return page.tileWorker ? built.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta name="tm-tile-worker" content="${worker}">`) : built;
}

async function buildSite() {
  const dist = join(REPO, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(join(dist, 'assets'), { recursive: true });

  const scripts = await build({
    ...siteScripts,
    absWorkingDir: REPO,
    minify: !process.env.TM_NOMINIFY, // TM_NOMINIFY=1 keeps names readable when tracing a page error
    outdir: 'dist/assets',
    entryNames: '[name]-[hash]',
    metafile: true,
    logLevel: 'warning',
  });
  const styles = await build({
    absWorkingDir: REPO,
    entryPoints: { style: STYLE_SOURCE },
    bundle: true,
    minify: true,
    outdir: 'dist/assets',
    entryNames: '[name]-[hash]',
    metafile: true,
    logLevel: 'warning',
  });

  if (process.env.TM_META) await writeFile(process.env.TM_META, JSON.stringify(scripts.metafile)); // what is in each chunk, for budget hunts
  const outputFor = (metafile, source) => Object.keys(metafile.outputs)
    .find((output) => metafile.outputs[output].entryPoint === source);
  const styleOutput = outputFor(styles.metafile, STYLE_SOURCE);
  const styleHref = './' + toPosix(relative('dist', styleOutput));

  const sizes = [];
  let overBudget = false;
  for (const [pageFile, page] of Object.entries(PAGES)) {
    const entryOutput = outputFor(scripts.metafile, page.source);
    const html = builtPage(await readFile(join(REPO, pageFile), 'utf8'), pageFile, page, {
      script: './' + toPosix(relative('dist', entryOutput)),
      style: styleHref,
      worker: './' + toPosix(relative('dist', outputFor(scripts.metafile, TILE_WORKER))),
    });
    await writeFile(join(dist, pageFile), html);

    let gzipBytes = gzipSync(html).length;
    for (const output of [...staticDownloads(scripts.metafile, entryOutput), styleOutput]) {
      gzipBytes += gzipSync(await readFile(join(REPO, output))).length;
    }
    const kilobytes = gzipBytes / 1024;
    const tooBig = page.budgetKB !== undefined && kilobytes > page.budgetKB;
    overBudget ||= tooBig;
    sizes.push({ page: pageFile, gzipBytes, budgetKB: page.budgetKB ?? null, ok: !tooBig });
  }

  await writeFile(join(dist, '.nojekyll'), '');
  // TM1.16.0: the public maps (read only, for everyone) beside the pages: maps/public/index.json and one file per map
  await cp(join(REPO, 'maps', 'public'), join(dist, 'maps', 'public'), { recursive: true });
  const files = {};
  for (const file of await listFiles(dist)) files[file] = sha256(await readFile(join(dist, file)));
  const version = { version: await appVersion(), build: sha256(JSON.stringify(files)).slice(0, 16), files, sizes };
  await writeFile(join(dist, 'version.json'), JSON.stringify(version, null, 1) + '\n');

  console.log(`Built ${version.version}, build ${version.build}`);
  for (const size of sizes) {
    const budget = size.budgetKB === null ? '' : `  (budget ${size.budgetKB} KB${size.ok ? '' : ' - OVER BUDGET'})`;
    console.log(`  ${size.page.padEnd(12)} ${(size.gzipBytes / 1024).toFixed(1).padStart(7)} KB gzip${budget}`);
  }
  if (overBudget) {
    console.error('Build failed: a page is over its download budget.');
    process.exitCode = 1;
  }
}

async function buildSingleFile() {
  const outDir = join(REPO, 'dist-single');
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const common = { absWorkingDir: REPO, bundle: true, minify: true, write: false, logLevel: 'warning', legalComments: 'none' };
  const script = await build({
    ...common,
    entryPoints: ['src/apps/single.js'],
    format: 'iife',
    target: TARGET,
    loader: { '.woff2': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl' }, // fonts and pictures are inside the one file
    logOverride: { 'empty-import-meta': 'silent' }, // font addresses are whole "data:" addresses here
    define: { __TM_SINGLE__: 'true' },
  });
  const style = await build({ ...common, entryPoints: [STYLE_SOURCE] });
  const version = await appVersion();
  const scriptText = script.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const html = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>Tabletop Map Editor ${version}</title>`,
    `<style>${style.outputFiles[0].text}</style>`,
    '</head>',
    '<body>',
    '<noscript>This app needs JavaScript switched on.</noscript>',
    `<script>${scriptText}</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
  await writeFile(join(outDir, 'index.html'), html);
  console.log(`Built single-file ${version}: dist-single/index.html, ${(html.length / 1024).toFixed(1)} KB, sha256 ${sha256(html).slice(0, 16)}`);
}

if (MAIN) await (process.argv.includes('--single') ? buildSingleFile() : buildSite());
