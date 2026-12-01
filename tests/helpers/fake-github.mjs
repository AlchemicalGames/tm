// A pretend GitHub "contents" API, enough of it for the map library: read, write (with the sha check that
// detects a file changed elsewhere), delete, list a folder, and describe the repo. The unit tests call it
// through a fake fetch; the browser tests answer the page's requests to api.github.com with it.
import { createHash } from 'node:crypto';

export const blobSha = (text) => {
  const body = Buffer.from(text, 'utf8');
  return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${body.length}\0`), body])).digest('hex');
};

export function createFakeGitHub({ owner = 'someone', repo = 'tm-maps', token = 'fake-library-token', isPrivate = true, canPush = true } = {}) {
  const files = new Map(); // path -> text
  const requests = []; // { method, path } of every call, for "how many requests" checks
  const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  /** Answer one request: { method, url, headers (lower-case names), body (text) } -> { status, headers, body }. */
  function handle({ method, url, headers = {}, body = '' }) {
    const { pathname } = new URL(url);
    requests.push({ method, path: pathname });
    if (headers.authorization !== 'Bearer ' + token) return json(401, { message: 'Bad credentials' });
    const base = `/repos/${owner}/${repo}`;
    if (pathname === base) return json(200, { full_name: `${owner}/${repo}`, private: isPrivate, permissions: { push: canPush } });
    if (!pathname.startsWith(base + '/contents/')) return json(404, { message: 'Not Found' });
    const path = decodeURIComponent(pathname.slice((base + '/contents/').length));
    if (method === 'GET') {
      if (files.has(path)) {
        const text = files.get(path);
        if ((headers.accept || '').includes('raw')) return { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: text };
        return json(200, { type: 'file', name: path.split('/').pop(), path, sha: blobSha(text) });
      }
      const inFolder = [...files.keys()].filter((file) => file.startsWith(path + '/') && !file.slice(path.length + 1).includes('/'));
      if (inFolder.length) return json(200, inFolder.map((file) => ({ type: 'file', name: file.split('/').pop(), path: file, sha: blobSha(files.get(file)) })));
      return json(404, { message: 'Not Found' });
    }
    const sent = body ? JSON.parse(body) : {};
    const current = files.has(path) ? blobSha(files.get(path)) : null;
    if (method === 'PUT') {
      if (current && sent.sha !== current) return json(sent.sha ? 409 : 422, { message: sent.sha ? `${path} does not match ${sent.sha}` : 'Invalid request. "sha" wasn\'t supplied.' });
      if (!current && sent.sha) return json(409, { message: 'sha given for a file that does not exist' });
      const text = Buffer.from(sent.content, 'base64').toString('utf8');
      files.set(path, text);
      return json(current ? 200 : 201, { content: { path, sha: blobSha(text) } });
    }
    if (method === 'DELETE') {
      if (!current) return json(404, { message: 'Not Found' });
      if (sent.sha !== current) return json(409, { message: 'sha does not match' });
      files.delete(path);
      return json(200, { content: null });
    }
    return json(405, { message: 'Method not allowed' });
  }

  /** A fetch() for createLibrary({ fetch }). */
  async function fetchLike(url, options = {}) {
    const headers = Object.fromEntries(Object.entries(options.headers || {}).map(([name, value]) => [name.toLowerCase(), value]));
    const answer = handle({ method: options.method || 'GET', url, headers, body: options.body || '' });
    return new Response(answer.body, { status: answer.status, headers: answer.headers });
  }

  /** Answer a Playwright route (the page's requests to api.github.com), including the browser's CORS pre-check. */
  async function fulfil(route) {
    const request = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PUT, DELETE, OPTIONS' };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const answer = handle({ method: request.method(), url: request.url(), headers: request.headers(), body: request.postData() || '' });
    await route.fulfill({ status: answer.status, headers: { ...answer.headers, ...cors }, body: answer.body });
  }

  return { owner, repo, token, files, requests, handle, fetch: fetchLike, fulfil, config: () => ({ owner, repo, branch: 'main', token }) };
}
