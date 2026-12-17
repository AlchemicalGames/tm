// Local work: builds the site unminified, watches the source, and reloads every open page when something changes.
// Usage: npm run dev [port]   (default 8123, this computer only; the same address as `npm run serve`, so the browser's
// saved settings carry over)
//
// The built files go in node_modules/.cache/tm-dev, never in dist/, so a running dev server can't disturb a test run.
import { watch } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { context } from 'esbuild';
import { PAGES, STYLE_SOURCE, TILE_WORKER, builtPage, siteScripts } from './build.mjs';
import { serveFolder } from './serve.mjs';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');

// Runs in each page. A failed build shows its first error along the top; the next good build reloads the page. After a
// restart of the dev server the build number differs, which also reloads.
const CLIENT = `(() => {
  let seen = '';
  new EventSource('/dev-events').onmessage = ({ data }) => {
    const { build, error } = JSON.parse(data);
    if (!error && seen && seen !== build) return location.reload();
    if (!error) seen = build;
    let bar = document.getElementById('devError');
    if (!error) return bar && bar.remove();
    seen ||= 'failed';
    if (!bar) document.body.append(bar = Object.assign(document.createElement('pre'), { id: 'devError' }));
    bar.style.cssText = 'position:fixed;inset:0 0 auto;z-index:2147483647;margin:0;padding:8px 12px;background:#7a1620;color:#fff;font:13px monospace;white-space:pre-wrap';
    bar.textContent = error;
  };
})();`;

/**
 * Start the dev server. `root` and `site` let the test use a tiny site of its own.
 * Resolves with { url, port, close() } once the first build is done.
 */
export async function startDev({ root = REPO, port = 0, out = join(root, 'node_modules/.cache/tm-dev'), site = { pages: PAGES, scripts: siteScripts, style: STYLE_SOURCE, worker: TILE_WORKER }, log = () => {} } = {}) {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  const open = new Set(); // the open pages' event streams
  const started = Date.now();
  let builds = 0;
  let last = '';
  const tell = (error = '') => {
    last = JSON.stringify({ build: `${started}-${++builds}`, error });
    for (const page of open) page.write(`data: ${last}\n\n`);
  };
  const writePages = async () => {
    for (const [file, page] of Object.entries(site.pages)) {
      const html = builtPage(await readFile(join(root, file), 'utf8'), file, page, { script: `./assets/${page.entry}.js`, style: './assets/style.css', worker: './assets/tile-worker.js' });
      await writeFile(join(out, file), html.replace('</head>', '<script src="/dev-reload.js" defer></script>\n</head>'));
    }
    await cp(join(root, 'maps/public'), join(out, 'maps/public'), { recursive: true }).catch((error) => { if (error.code !== 'ENOENT') throw error; });
  };

  let from = 0;
  const tellPages = {
    name: 'tell-pages',
    setup(build) {
      build.onStart(() => { from = performance.now(); });
      build.onEnd(({ errors: [error] }) => {
        const where = error && error.location ? `${error.location.file}:${error.location.line}: ` : '';
        log(error ? `Build failed: ${where}${error.text}` : `Built in ${Math.round(performance.now() - from)} ms`);
        tell(error ? where + error.text : '');
      });
    },
  };
  await writePages();
  const builder = await context({
    ...site.scripts,
    entryPoints: { ...site.scripts.entryPoints, style: site.style },
    absWorkingDir: root,
    outdir: join(out, 'assets'),
    entryNames: '[name]',
    sourcemap: true,
    logLevel: 'silent',
    plugins: [tellPages],
  });
  let server;
  try {
    server = await serveFolder(out, { port, answer(request, response) {
      if (request.url === '/dev-reload.js') {
        response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }).end(CLIENT);
      } else if (request.url === '/dev-events') {
        response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
        response.write(`data: ${last}\n\n`);
        open.add(response);
        response.on('close', () => open.delete(response));
      } else return false;
      return true;
    } });
    await builder.watch();
    while (!builds) await new Promise((done) => setTimeout(done, 20));
  } catch (error) {
    await builder.dispose();
    await server?.close();
    throw error;
  }

  // the page files and public maps aren't scripts, so esbuild doesn't watch them
  let later;
  const pagesChanged = (_, file) => {
    if (file && !(file in site.pages) && !/\.json$/.test(file)) return;
    clearTimeout(later);
    later = setTimeout(() => writePages().then(() => tell(), (error) => { log(error.message); tell(error.message); }), 50);
  };
  const watchers = [root, join(root, 'maps/public')].flatMap((folder) => { try { return [watch(folder, pagesChanged)]; } catch { return []; } });

  return {
    url: server.url,
    port: server.port,
    async close() {
      clearTimeout(later);
      for (const watcher of watchers) watcher.close();
      for (const page of open) page.end();
      await builder.dispose();
      await server.close();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8123;
  try {
    const { url } = await startDev({ port, log: (line) => console.log(line) });
    console.log(`Watching src/. Open ${url} (Ctrl+C stops it)`);
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use: stop the other server, or run: npm run dev -- ${port + 1}` : error);
    process.exit(1);
  }
}
