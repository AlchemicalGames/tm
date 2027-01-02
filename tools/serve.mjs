// Tiny static file server for local work and the browser tests.
// Usage: node tools/serve.mjs [folder] [port]   (default: dist on 8123, this computer only)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/**
 * Serve a folder. `basePath` mimics GitHub Pages, where the site lives under /<repo>/.
 * `answer(request, response)` may take a request itself by returning true (tools/dev.mjs).
 * Resolves with { url, port, close() }.
 */
export function serveFolder(folder, { port = 0, basePath = '/', answer = null } = {}) {
  const root = resolve(folder);
  const base = basePath.endsWith('/') ? basePath : basePath + '/';

  const server = createServer(async (request, response) => {
    if (answer && answer(request, response)) return;
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (!pathname.startsWith(base)) {
        response.writeHead(404).end('Not found');
        return;
      }
      let filePath = normalize(join(root, pathname.slice(base.length)));
      if (filePath !== root && !filePath.startsWith(root + sep)) {
        response.writeHead(403).end('Forbidden');
        return;
      }
      const info = await stat(filePath).catch(() => null);
      if (info && info.isDirectory()) filePath = join(filePath, 'index.html');
      const body = await readFile(filePath);
      response.writeHead(200, {
        'Content-Type': CONTENT_TYPES[extname(filePath)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });

  return new Promise((resolveServer, rejectServer) => {
    server.once('error', rejectServer);
    server.listen(port, '127.0.0.1', () => {
      const actualPort = server.address().port;
      resolveServer({
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}${base}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2] || 'dist';
  const port = Number(process.argv[3]) || 8123;
  const running = await serveFolder(folder, { port });
  console.log(`Serving ${folder} at ${running.url}`);
}
