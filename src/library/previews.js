// TM1.23.0 (B): map previews. Each map saved in the editor gets a small picture of the whole map (240 × 150, WebP),
// kept beside it in the library as maps/previews/<map id>.webp, so the map files and maps/index.json stay as they are.
// A folder and this browser keep the picture's bytes; a GitHub repo gets it through the contents API (base64). The
// public maps' pictures are files beside them: maps/public/previews/<id>.webp. Loaded only where pictures are shown.
// (store.js's PUBLIC_PREFIX, written out here: importing part of a first-load chunk would split it, see CLAUDE.md)
const PUBLIC_PREFIX = 'public:';
const isPublicId = (id) => typeof id === 'string' && id.startsWith(PUBLIC_PREFIX);

export const PREVIEW_W = 240;
export const PREVIEW_H = 150;
export const previewPath = (id) => `maps/previews/${id}.webp`;
const safe = (id) => /^[a-z0-9][a-z0-9-]*$/i.test(String(id || ''));

const cache = new Map(); // `${kind}|${id}` -> Promise<url | null>
const key = (store, id) => (store.kind() || 'browser') + '|' + id;

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(start, start + 0x8000));
  return btoa(binary);
}
const ghUrl = (io, cfg, path, forRead) => `${io.repoUrl(cfg)}/contents/${path.split('/').map(encodeURIComponent).join('/')}` + (forRead ? '?ref=' + encodeURIComponent(cfg.branch) : '');

/** The picture's address (a data:, blob: or file URL), or null when the map has none yet. Never throws. */
export function previewUrl(store, id) {
  if (!id) return Promise.resolve(null);
  const k = key(store, id);
  if (!cache.has(k)) cache.set(k, readPreview(store, id).catch(() => null));
  return cache.get(k);
}
async function readPreview(store, id) {
  if (isPublicId(id)) {
    const bare = id.slice(PUBLIC_PREFIX.length);
    if (!safe(bare)) return null;
    const url = new URL('maps/public/previews/' + bare + '.webp', globalThis.location.href).href;
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok ? url : null;
  }
  if (!safe(id)) return null;
  if (store.kind() === 'github') {
    const io = store.github.io;
    const cfg = io.need();
    const info = await io.request(cfg, 'GET', ghUrl(io, cfg, previewPath(id), true));
    return info && info.content ? 'data:image/webp;base64,' + String(info.content).replace(/\s/g, '') : null;
  }
  const blob = await (await import('./local.js')).blobFiles(store.kind() || 'browser').read(previewPath(id));
  return blob ? URL.createObjectURL(blob) : null;
}

/** Keep `blob` as map `id`'s picture (not for public maps). Resolves true when kept. */
export async function savePreview(store, id, blob) {
  if (!blob || !safe(id) || isPublicId(id)) return false;
  const path = previewPath(id);
  if (store.kind() === 'github') {
    const io = store.github.io;
    const cfg = io.need();
    const body = { message: 'Map preview', content: await blobToBase64(blob), branch: cfg.branch };
    const sha = await io.remoteSha(cfg, path);
    if (sha) body.sha = sha;
    await io.request(cfg, 'PUT', ghUrl(io, cfg, path, false), { body });
  } else await (await import('./local.js')).blobFiles(store.kind() || 'browser').write(path, blob);
  cache.set(key(store, id), Promise.resolve(store.kind() === 'github' ? 'data:image/webp;base64,' + (await blobToBase64(blob)) : URL.createObjectURL(blob)));
  return true;
}

/** Forget what was read (after the place things are saved in changes). */
export const forgetPreviews = () => cache.clear();
