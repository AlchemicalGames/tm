// The DM's own monster pictures: per kind of monster (kept in this browser) or for one token only.
import { monBase, monOf } from '../../../rules/monster-list.js';
import { V } from '../../../viewer/board.js';
import { $ } from '../../../viewer/view.js';
import { cbRender } from '../combat/turns.js';
import { prefs } from '../prefs.js';
import { sessionLink } from '../session-link.js';
import { scr } from '../screen/state.js';
import { toast } from '../screen/toast.js';
import { tvSend } from '../screen/tv-link.js';
import { PICS, picKey, picSet } from '../tokens/pictures.js';
import { tokChanged } from '../tokens/place.js';


// monster pictures of the DM's own, per kind of monster, kept in this browser
export const MPIC_KEY = 'monpics';
let MPIC = {};
export function mpicLoad() {
  try {
    MPIC = JSON.parse(prefs.getItem(MPIC_KEY) || '{}') || {};
  } catch (e) {
    MPIC = {};
  }
  mpicPut();
}
/** This browser's monster pictures, for every kind that has no picture yet (after loading a game, say). */
export function mpicPut() {
  for (const k in MPIC) if (!PICS.has('mp:' + k)) picSet('mp:' + k, MPIC[k]);
}
export function mpicSave() {
  try {
    prefs.setItem(MPIC_KEY, JSON.stringify(MPIC));
    return true;
  } catch (e) {
    toast('This browser\u2019s storage is full: the picture is used this session but won\u2019t be remembered.');
    return false;
  }
}
export function mpSend(fn) {
  const ks = new Set();
  for (const t of V.tokens) {
    const k = picKey(t);
    if (k && PICS.has(k)) ks.add(k);
  }
  for (const k of ks) fn({ t: 'pic', id: k, d: PICS.get(k) });
}
export async function monPicFile(f) {
  if (!f || !/^image\//.test(f.type)) {
    toast('Please choose a picture (PNG, JPG or WebP).');
    return null;
  }
  try {
    const u = URL.createObjectURL(f),
      im = new Image();
    im.src = u;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const g = c.getContext('2d'),
      w = im.naturalWidth,
      h = im.naturalHeight,
      s = Math.max(192 / w, 192 / h);
    g.drawImage(im, (192 - w * s) / 2, (192 - h * s) / 2, w * s, h * s);
    URL.revokeObjectURL(u);
    for (const q of [0.82, 0.7, 0.55]) {
      let d = c.toDataURL('image/webp', q);
      if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', q);
      if (d.length < 120000) return d;
    }
  } catch (e) {
    // not a picture this browser can read: said below
  }
  toast('That picture couldn\u2019t be read. Try another one.');
  return null;
}
export function monPicPick(t, only, cx, cy) {
  let f = $('monPicIn');
  if (!f) {
    f = document.createElement('input');
    f.type = 'file';
    f.id = 'monPicIn';
    f.accept = 'image/png,image/jpeg,image/webp';
    f.hidden = true;
    document.body.append(f);
  }
  f.onchange = async (e) => {
    const F = e.target.files[0];
    e.target.value = '';
    const d = await monPicFile(F);
    if (!d) return;
    if (only) {
      picSet(t.id, d);
      t.pic = 1;
      tvSend({ t: 'pic', id: t.id, d });
      toast('Picture set for ' + t.nm + '.');
    } else {
      const key = picKey(t);
      if (!key) return;
      MPIC[key.slice(3)] = d;
      mpicSave();
      picSet(key, d);
      tvSend({ t: 'pic', id: key, d });
      const m = monOf(t);
      toast(
        'Picture set for every ' +
          (m ? m.n : monBase(t.nm) || 'one like it') +
          '. It\u2019s remembered in this browser.',
      );
    }
    tokChanged();
    cbRender();
    if (scr.menuTok === t) sessionLink.showTokMenu(t, cx, cy);
  };
  f.click();
}
export function monPicDrop(t, cx, cy) {
  if (t.pic && PICS.has(t.id)) {
    PICS.delete(t.id);
    t.pic = 0;
    tvSend({ t: 'pic', id: t.id, d: null });
  } else {
    const key = picKey(t);
    if (key && PICS.has(key)) {
      PICS.delete(key);
      delete MPIC[key.slice(3)];
      mpicSave();
      tvSend({ t: 'pic', id: key, d: null });
    }
  }
  tokChanged();
  cbRender();
  sessionLink.showTokMenu(t, cx, cy);
}
