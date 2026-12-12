// TM1.23.0 (B): a map's little picture wherever a map is picked (the Open map lists, recent maps, the campaign picker,
// the Campaigns page's Maps tab, the home page's campaign cards). A map with no picture yet shows a plain map icon until
// it's next saved in the editor. Loaded with the lists, never on a first page load.
import { iconSvg } from '../../ui/icons.js';
import { previewUrl } from '../../library/previews.js';

export const THUMB_CSS = `.mapThumb{flex:none;display:inline-flex;align-items:center;justify-content:center;width:96px;height:60px;border-radius:7px;
background:#14171c center/cover no-repeat;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:#8d96a3;overflow:hidden}
.mapThumb.has svg{display:none}`;

let styled = false;
function style() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = THUMB_CSS;
  document.head.append(s);
}

/**
 * A picture element for map `id` in `store` (the map icon until the picture arrives). `find()` may resolve the id later
 * (a campaign that knows its map only by name). Extra classes in `cls`.
 */
export function mapThumb(store, id, cls = '', find = null) {
  style();
  const span = document.createElement('span');
  span.className = 'mapThumb' + (cls ? ' ' + cls : '');
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = iconSvg('map', 22);
  Promise.resolve(id || (find ? find() : null)).then((mapId) => (mapId ? previewUrl(store, mapId) : null)).then((url) => {
    if (!url) return;
    span.style.backgroundImage = `url("${url}")`;
    span.classList.add('has');
    span.dataset.preview = '1';
  }).catch(() => {});
  return span;
}

/** A map's id from its name in the library (your maps, then the public ones), for campaigns saved before TM1.23.0. */
export function mapIdByName(store) {
  let all = null;
  return async (name) => {
    if (!name) return null;
    all ||= Promise.all([store.list().catch(() => []), store.listPublic().catch(() => [])]).then(([a, b]) => [...a, ...b]);
    const n = String(name).replace(/\.json$/i, '').trim().toLowerCase();
    const hit = (await all).find((m) => String(m.name).trim().toLowerCase() === n);
    return hit ? hit.id : null;
  };
}
