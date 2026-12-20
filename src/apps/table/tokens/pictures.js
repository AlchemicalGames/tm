// Token pictures: one per token or per kind of monster, kept in PICS (token id or "mp:<monster>" -> data URL), sent once
// to the TV and each player, never saved with the map. Shared by the DM table, the TV and a player's page.
import { monBase, monKeyOf } from '../../../rules/monster-list.js';
import { draw } from '../../../viewer/frame.js';

export const PICS = new Map();
export function picSet(id, d) {
  if (
    typeof id !== 'string' ||
    typeof d !== 'string' ||
    !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d) ||
    d.length > 200000
  )
    return;
  PICS.set(id, d);
}
export const PIMG = new Map();
export function picImg(id) {
  const d = PICS.get(id);
  if (!d) return null;
  let c = PIMG.get(id);
  if (!c || c.d !== d) {
    const im = new Image();
    c = { d, im };
    PIMG.set(id, c);
    im.onload = () => draw();
    im.src = d;
  }
  return c.im.complete && c.im.naturalWidth ? c.im : null;
}
// a picture from a player: re-drawn through a canvas at 256\u00d7256 so only plain pixels are kept
export async function rsPic(d) {
  if (typeof d !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(d) || d.length > 180000) return null;
  try {
    const im = new Image();
    im.src = d;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'),
      w = im.naturalWidth,
      h = im.naturalHeight;
    if (!w || !h) return null;
    const s = Math.max(256 / w, 256 / h);
    g.drawImage(im, (256 - w * s) / 2, (256 - h * s) / 2, w * s, h * s);
    let o = c.toDataURL('image/webp', 0.8);
    if (!/^data:image\/webp/.test(o)) o = c.toDataURL('image/jpeg', 0.8);
    return o.length <= 180000 ? o : null;
  } catch (e) {
    return null;
  }
}
export const mpSlug = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
export function picKey(t) {
  if (!t || t.k === 'p') return null;
  const k = t.mk || monKeyOf(t) || mpSlug(monBase(t.nm));
  return k ? 'mp:' + k : null;
}
export function monPicImg(t) {
  const k = picKey(t);
  return k && PICS.has(k) ? picImg(k) : null;
}
