// Built-in SRD 5.1 monsters, the stat card and blood on the ground.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './game-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { prefs } from '../prefs.js';
import { $, PICS, view } from './basics.js';
import { cbRender, picImg, picSet } from './combat.js';
import { V } from './rooms.js';
import { draw } from './screen-2.js';
import { toWorldPt, toast } from './session.js';
import { CONDMAP, dmOn, mkEl, snapTok, tokAt, tokCells, tokChanged } from './tokens.js';
import { hideTokMenu, renderTokPanel, showTokMenu } from './tv-2.js';
import { tvSend } from './tv.js';
import { badgeUnder } from './effect-hover.js';
import { addDummy, hpWords } from '../../../rules/dummy.js';
import { mapScene } from '../../../engine/scene/index.js';
import { emit } from '../../../plugins/host.js';

/* ---------- v63: built-in monster data. Monster statistics: System Reference Document 5.1 by Wizards of the Coast LLC,
   CC BY 4.0 (creativecommons.org/licenses/by/4.0). Monster silhouettes: game-icons.net (Lorc, Delapouite and contributors),
   CC BY 3.0. Packed as gzip+base64 JSON {m: monsters by SRD index, i: icon paths (512 box)}; unpacked the first time it is needed. ---------- */
// TM0.7: SRD_GZ is in ../srd-data.js, fetched by srdLoad() (its own download)
/* ---------- v63: built-in SRD monsters. Type a monster's name when adding monsters (or pick it in the token menu): size and
   HP fill in, the token shows a silhouette of the creature instead of initials, and the DM gets a stat card on hover
   (only while DM things are showing \u2014 two screens, or T \u2014 or with Shift held on a shared screen). The DM can give any
   monster a picture of their own: for every monster of that kind (kept in this browser) or for one token only.
   Players get the icon / picture key, never which monster's stats a token uses. ---------- */
vs.SRD = null;
vs.SRDN = null;
vs.SRDP = null;
export const SZN = { T: 0.5, S: 1, M: 1, L: 2, H: 3, G: 4 };
export const SZW = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
export function srdLoad() {
  if (vs.SRD) return Promise.resolve(vs.SRD);
  if (vs.SRDP) return vs.SRDP;
  vs.SRDP = (async () => {
    try {
      const { SRD_GZ } = await import('../srd-data.js'); // TM0.7: its own download
      const b = Uint8Array.from(atob(SRD_GZ), (c) => c.charCodeAt(0)),
        st = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
      const D = JSON.parse(await new Response(st).text()),
        N = new Map();
      addDummy(D); // TM1.15.0: the training dummy
      for (const k in D.m) {
        const n = D.m[k].n.toLowerCase();
        N.set(n, k);
        N.set(k.replace(/-/g, ' '), k);
      }
      for (const k in D.m) {
        const n = D.m[k].n.toLowerCase();
        for (const a of n.split(/\s*\/\s*|\s*\(|\)|,\s*/))
          if (a && a.length > 2 && !N.has(a.trim())) N.set(a.trim(), k);
      } // "Vampire, Vampire Form" \u2192 vampire, "Succubus/Incubus" \u2192 both
      vs.SRD = D;
      vs.SRDN = N;
      srdList();
      draw();
      return D;
    } catch (e) {
      console.error('monster data', e);
      return null;
    }
  })();
  return vs.SRDP;
}
export function srdList() {
  if (!vs.SRD || $('srdList')) return;
  const L = document.createElement('datalist');
  L.id = 'srdList';
  for (const k of Object.keys(vs.SRD.m).sort((a, b) => vs.SRD.m[a].n.localeCompare(vs.SRD.m[b].n))) {
    const o = document.createElement('option');
    o.value = vs.SRD.m[k].n;
    L.append(o);
  }
  document.body.append(L);
}
export const monBase = (n) =>
  String(n || '')
    .trim()
    .replace(/\s+\d+$/, '')
    .toLowerCase();
export const monFind = (n) =>
  vs.SRDN
    ? vs.SRDN.get(
        String(n || '')
          .trim()
          .toLowerCase(),
      ) ||
      vs.SRDN.get(monBase(n)) ||
      null
    : null;
export function monKeyOf(t) {
  if (!t || t.k === 'p' || t.mon === '-' || !vs.SRD) return null;
  if (t.mon && vs.SRD.m[t.mon]) return t.mon;
  return monFind(t.nm);
}
export const monOf = (t) => {
  const k = monKeyOf(t);
  return k ? vs.SRD.m[k] : null;
};
export const iconOf = (t) => (t.k === 'p' ? null : t.ic || (monOf(t) || {}).ic || null);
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
// the silhouette inside the token
export const ICP = new Map();
export function monIcon(g, t, R, dead) {
  if (!vs.SRD && t.k !== 'p') srdLoad(); // TM0.7: the TV and players' pages fetch the monster data when a monster is first drawn
  const ic = iconOf(t);
  if (!ic || !vs.SRD || !vs.SRD.i[ic]) return false;
  let P = ICP.get(ic);
  if (!P) {
    P = new Path2D(vs.SRD.i[ic]);
    ICP.set(ic, P);
  }
  const w = R * 1.36,
    k = w / 512;
  g.save();
  g.translate(-w / 2, -w / 2 + R * 0.02);
  g.scale(k, k);
  g.fillStyle = 'rgba(10,8,6,.45)';
  g.translate(9, 12);
  g.fill(P);
  g.translate(-9, -12);
  g.fillStyle = dead ? '#d8d4cc' : '#fff8ea';
  g.fill(P);
  g.restore();
  return true;
}
// monster pictures of the DM's own, per kind of monster, kept in this browser
export const MPIC_KEY = 'monpics';
vs.MPIC = {};
export function mpicLoad() {
  try {
    vs.MPIC = JSON.parse(prefs.getItem(MPIC_KEY) || '{}') || {};
  } catch (e) {
    vs.MPIC = {};
  }
  for (const k in vs.MPIC) if (!PICS.has('mp:' + k)) picSet('mp:' + k, vs.MPIC[k]);
}
export function mpicSave() {
  try {
    prefs.setItem(MPIC_KEY, JSON.stringify(vs.MPIC));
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
  } catch (e) {}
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
      vs.MPIC[key.slice(3)] = d;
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
    if (vs.menuTok === t) showTokMenu(t, cx, cy);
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
      delete vs.MPIC[key.slice(3)];
      mpicSave();
      tvSend({ t: 'pic', id: key, d: null });
    }
  }
  tokChanged();
  cbRender();
  showTokMenu(t, cx, cy);
}
// rolling hit points from the hit dice ("2d6", "19d12+133")
export function rollDice(hd) {
  const m = String(hd || '')
    .replace(/\s+/g, '')
    .match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m) return 0;
  let s = +(m[3] || 0);
  for (let i = 0; i < +m[1]; i++) s += 1 + Math.floor(Math.random() * +m[2]);
  return Math.max(1, s);
}
// token menu: which SRD monster this token uses, its stat card, its picture
export function monMenu(M, t, cx, cy) {
  if (!vs.SRD) {
    srdLoad().then(() => {
      if (vs.menuTok === t) showTokMenu(t, cx, cy);
    });
    return;
  }
  const m = monOf(t);
  M.append(mkEl('div', 'lbl', 'Monster stats \u00b7 built-in SRD monsters'));
  const r = mkEl('div', 'row'),
    inp = mkEl('input');
  inp.type = 'text';
  inp.setAttribute('list', 'srdList');
  inp.value = m ? m.n : '';
  inp.placeholder = t.mon === '-' ? 'None (type a monster)' : 'Type a monster, e.g. Goblin';
  inp.style.flex = '1';
  inp.setAttribute('aria-label', 'SRD monster');
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.stopPropagation();
      inp.blur();
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      inp.value = m ? m.n : '';
      inp.blur();
    }
  };
  inp.onchange = () => {
    const v = inp.value.trim();
    if (!v) {
      t.mon = '-';
      tokChanged();
      showTokMenu(t, cx, cy);
      return;
    }
    const k = monFind(v);
    if (!k) {
      toast('There\u2019s no built-in monster called \u201c' + v + '\u201d. Pick one from the list.');
      inp.value = m ? m.n : '';
      return;
    }
    const old = m,
      n = vs.SRD.m[k];
    t.mon = k;
    if (!(t.hpMax > 0) || (old && t.hpMax === old.hp)) {
      t.hpMax = t.hp = n.hp;
      t.cond = (t.cond || []).filter((c) => c !== 'dead');
    }
    t.sz = SZN[n.z] || 1;
    const [x, y] = snapTok(t.x, t.y, t.sz);
    t.x = x;
    t.y = y;
    tokChanged();
    showTokMenu(t, cx, cy);
  };
  r.append(inp);
  if (m) {
    const sc = mkEl('button', 'sm', 'Stat card');
    sc.title = 'Show the full stat card (stays open)';
    sc.onclick = () => {
      hideTokMenu();
      monCardShow(t, cx, cy, true);
    };
    r.append(sc);
  }
  M.append(r);
  if (m)
    M.append(
      mkEl(
        'p',
        'hint',
        'CR ' +
          m.cr +
          ' \u00b7 AC ' +
          m.ac.split(' (')[0] +
          ' \u00b7 ' +
          hpWords(m) +
          ' HP (' +
          m.hd +
          ') \u00b7 speed ' +
          m.sp,
      ),
    );
  const pr = mkEl('div', 'row'),
    own = t.pic && PICS.has(t.id),
    kind = picKey(t) && PICS.has(picKey(t)),
    pb = mkEl('button', 'sm', 'Picture\u2026'),
    ol = mkEl('label', 'check'),
    oc = mkEl('input');
  oc.type = 'checkbox';
  oc.checked = !!own;
  ol.append(oc, document.createTextNode(' only this one'));
  ol.title =
    'Off: every ' +
    (m ? m.n : 'one with this name') +
    ' gets the picture (remembered in this browser). On: just this token.';
  pb.title = 'Use your own picture instead of the silhouette';
  pb.onclick = () => monPicPick(t, oc.checked, cx, cy);
  pr.append(pb, ol);
  if (own || kind) {
    const rm = mkEl('button', 'sm', 'Remove picture');
    rm.title = own
      ? 'Remove this token\u2019s own picture'
      : 'Remove the picture for every ' + (m ? m.n : 'one like it');
    rm.onclick = () => monPicDrop(t, cx, cy);
    pr.append(rm);
  }
  M.append(pr);
}
// Tokens panel: typing a monster's name fills in its size and HP
// TM1.0.5: the monster search and its info line are in creatures.js now (monPanelHook went with the old panel)
export function monPlaceItem(d, base) {
  const k = vs.SRD ? monFind(base) : null;
  if (!k) return d;
  d.mon = k;
  if (!(d.hp > 0)) d.hp = vs.SRD.m[k].hp; // TM0.9.1: HP left blank: the monster's own (average) HP
  if (renderTokPanel.roll) {
    const r = rollDice(vs.SRD.m[k].hd);
    if (r) d.hp = r;
  }
  return d;
}
// old maps: monsters placed with the editor's token stamp get their HP from the SRD when the name matches
export function monFill(L) {
  const go = () => {
    let ch = false;
    for (const t of L)
      if (t.k !== 'p' && !(t.hpMax > 0)) {
        const m = monOf(t);
        if (m) {
          t.hp = t.hpMax = m.hp;
          ch = true;
        }
      }
    return ch;
  };
  if (vs.SRD) go();
  else
    srdLoad().then(() => {
      if (go() && V.tokens === L && vs.ROLE === 'dm') tokChanged();
    });
  return L;
}
/* ----- the stat card ----- */
export const mcEsc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const mcMod = (v) => {
  const m = Math.floor((v - 10) / 2);
  return (m >= 0 ? '+' : '\u2212') + Math.abs(m);
};
export function mcDesc(d) {
  return mcEsc(d)
    .replace(
      /^(Melee or Ranged Weapon Attack|Melee Weapon Attack|Ranged Weapon Attack|Melee Spell Attack|Ranged Spell Attack):/,
      '<i>$1:</i>',
    )
    .replace(/\bHit:/g, '<i>Hit:</i>')
    .replace(/\n+/g, '<br>');
}
export function mcFeats(title, L) {
  if (!L || !L.length) return '';
  return (
    (title ? '<h4>' + title + '</h4>' : '') +
    L.map((f) => '<p><b>' + mcEsc(f[0]) + '.</b> ' + mcDesc(f[1]) + '</p>').join('')
  );
}
export function monCardHtml(m, t, pin) {
  const nm =
    t.nm && monBase(t.nm) !== m.n.toLowerCase()
      ? mcEsc(t.nm) + ' <small>(' + mcEsc(m.n) + ')</small>'
      : mcEsc(t.nm || m.n);
  const hp = t.hpMax > 0 ? '<b>' + t.hp + '</b> / ' + t.hpMax : hpWords(m),
    cs = (t.cond || []).filter((c) => CONDMAP[c]).map((c) => CONDMAP[c][1]);
  const ln = (k, v, c) =>
    v ? '<div class="mcL' + (c ? ' ' + c : '') + '"><b>' + k + '</b> ' + mcEsc(v) + '</div>' : '';
  return (
    (pin ? '<button class="mcX" aria-label="Close" title="Close (Esc)">\u00d7</button>' : '') +
    '<h3>' +
    nm +
    '</h3><div class="mcSub">' +
    SZW[m.z] +
    ' ' +
    mcEsc(m.t) +
    ', ' +
    mcEsc(m.a) +
    '</div>' +
    (cs.length ? '<div class="mcNow">' + cs.map(mcEsc).join(' \u00b7 ') + '</div>' : '') +
    '<div class="mcTop"><span><b>AC</b> ' +
    mcEsc(m.ac) +
    '</span><span><b>HP</b> ' +
    hp +
    ' <small>(' +
    mcEsc(m.hd) +
    ')</small></span><span><b>Speed</b> ' +
    mcEsc(m.sp) +
    '</span></div>' +
    '<table class="mcAb"><tr>' +
    ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((a) => '<th>' + a + '</th>').join('') +
    '</tr><tr>' +
    m.ab.map((v) => '<td>' + v + ' <small>(' + mcMod(v) + ')</small></td>').join('') +
    '</tr></table>' +
    ln('Saving throws', m.sv) +
    ln('Skills', m.sk) +
    ln('Vulnerable', m.vu, 'weak') +
    ln('Resists', m.re, 'res') +
    ln('Immune', m.im, 'res') +
    ln('Condition immunities', m.ci, 'res') +
    ln('Senses', m.se) +
    ln('Languages', m.la) +
    '<div class="mcL"><b>Challenge</b> ' +
    m.cr +
    ' (' +
    Number(m.xp).toLocaleString() +
    ' XP) \u00b7 proficiency +' +
    m.pb +
    '</div>' +
    mcFeats('', m.tr) +
    mcFeats('Actions', m.ac2) +
    mcFeats('Bonus actions', m.ba) +
    mcFeats('Reactions', m.rx) +
    mcFeats('Legendary actions', m.lg) +
    '<div class="mcFoot">SRD 5.1 \u00b7 CC BY 4.0</div>'
  );
}
export const MC = { id: null, pin: false, t: 0, last: null };
// TM1.21.0 (H): a monster's sheet (a pinned card: Stat card, the bar's sheet button, a click on the hover card) opens in
// the right sidebar, the way a player's sheet does; the hover card stays a quick look
let sheetSide = null;
function monSheetSide(C, t, m) {
  return import('../../../ui/side-panel.js').then((S) => {
    sheetSide ||= S.sidePanel({ id: 'monSheet', icon: 'skull', title: 'Monster', cls: 'monSheetP', onClose: () => {
      if (MC.pin) (MC.pin = false), (MC.id = null);
      const c = $('monCard');
      if (c && sheetSide && sheetSide.body.contains(c)) (c.hidden = true), c.classList.remove('pin'), document.body.append(c);
    } });
    if (!MC.pin || MC.id !== t.id) return;
    sheetSide.title(t.nm || m.n);
    if (C.parentNode !== sheetSide.body) sheetSide.body.append(C);
    C.hidden = false;
    sheetSide.open();
    C.scrollTop = 0;
  });
}
export function monCardShow(t, cx, cy, pin) {
  const m = monOf(t);
  if (!m) return;
  let C = $('monCard');
  if (!pin && C && MC.pin) return; // the sheet in the sidebar stays
  if (!C) {
    C = mkEl('div', 'vpop');
    C.id = 'monCard';
    C.setAttribute('role', 'dialog');
    C.setAttribute('aria-label', 'Stat card');
    document.body.append(C);
  }
  C.innerHTML = monCardHtml(m, t, pin);
  C.classList.toggle('pin', !!pin);
  C.hidden = false;
  MC.id = t.id;
  MC.pin = !!pin;
  if (pin) {
    const x = C.querySelector('.mcX');
    if (x) x.onclick = () => monCardHide(true);
    C.scrollTop = 0;
  }
  emit('monCard', C, m, t, !!pin); // TM0.9: roll buttons on a pinned card, rule tooltips (dnd plug-in)
  if (pin) {
    if (C.parentNode === document.body) C.hidden = true; // until it's in the sidebar
    return void monSheetSide(C, t, m);
  }
  const z = parseFloat(getComputedStyle(C).zoom) || 1,
    r = C.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight;
  let x = cx + 28;
  if (x + r.width > W - 8) x = cx - 28 - r.width;
  x = Math.max(8, Math.min(W - r.width - 8, x));
  const y = Math.max(8, Math.min(H - r.height - 8, cy - Math.min(r.height * 0.3, 120)));
  C.style.left = x / z + 'px';
  C.style.top = y / z + 'px';
}
export function monCardHide(pinToo) {
  clearTimeout(MC.t);
  const C = $('monCard');
  if (!C || C.hidden) return;
  if (MC.pin && !pinToo) return;
  if (MC.pin && sheetSide) return void sheetSide.close(); // TM1.21.0 (H): it puts the card back
  C.hidden = true;
  MC.id = null;
  MC.pin = false;
}
export function monCardHover(e) {
  if (vs.ROLE !== 'dm') return;
  MC.last = e;
  clearTimeout(MC.t);
  if (!V.loaded || vs.ptr || vs.vTool || e.pointerType !== 'mouse' || !$('tokMenu').hidden) {
    monCardHide(false);
    return;
  }
  if (badgeUnder(e)) return void monCardHide(false); // TM1.15.0: an effect's own popup instead
  const t = tokAt(toWorldPt(e)),
    ok = t && t.k !== 'p' && (dmOn() || e.shiftKey) && monOf(t);
  if (!ok) {
    monCardHide(false);
    return;
  }
  if (MC.pin && MC.id !== t.id) return;
  const C = $('monCard');
  if (C && !C.hidden && MC.id === t.id) return;
  MC.t = setTimeout(() => monCardShow(t, e.clientX, e.clientY, false), C && !C.hidden ? 60 : 280);
}
if (vs.ROLE === 'dm') {
  view.addEventListener('pointermove', monCardHover);
  view.addEventListener('pointerdown', () => monCardHide(false));
  view.addEventListener('pointerleave', () => {
    clearTimeout(MC.t);
    monCardHide(false);
  });
  view.addEventListener('wheel', () => monCardHide(false), { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && MC.pin) {
      monCardHide(true);
      return;
    }
    if (e.key === 'Shift' && MC.last && !e.repeat) {
      const q = MC.last;
      monCardHover({ clientX: q.clientX, clientY: q.clientY, pointerType: 'mouse', shiftKey: true });
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' && !dmOn()) monCardHide(false);
  });
}
{
  const st = document.createElement('style');
  st.textContent = `
#monCard{position:fixed;z-index:30;width:340px;max-height:min(78vh,720px);overflow:auto;pointer-events:none;background:#f4ead2;color:#2a1d12;border:1px solid #8a6a3a;border-radius:10px;padding:12px 14px 10px;box-shadow:0 12px 34px rgba(0,0,0,.55);font:12.5px/1.42 var(--font-body),system-ui,sans-serif}
#monCard.pin{pointer-events:auto}
.monSheetP .sideB{background:#f4ead2;border-radius:0 0 12px 12px;padding:0}.monSheetP #monCard{position:relative!important;left:auto!important;top:auto!important;width:auto;max-height:none;box-shadow:none;border:0;border-radius:0;zoom:1}.monSheetP #monCard .mcX{display:none}
#monCard h3{margin:0;font:700 17px Cinzel,Georgia,serif;color:#7a1a10;padding-right:22px}#monCard h3 small{font:600 12px var(--font-body),system-ui,sans-serif;color:#6a5040}
#monCard .mcSub{font-style:italic;color:#5a4636;margin:1px 0 6px}
#monCard .mcNow{display:inline-block;background:#7a1a10;color:#fff3e0;border-radius:6px;padding:1px 7px;margin:0 0 6px;font-weight:600;font-size:11.5px}
#monCard .mcTop{display:flex;flex-wrap:wrap;gap:4px 12px;border-top:2px solid #9a2a1a;border-bottom:2px solid #9a2a1a;padding:5px 0;margin-bottom:6px}
#monCard .mcAb{width:100%;border-collapse:collapse;text-align:center;margin:2px 0 6px}#monCard .mcAb th{color:#7a1a10;font-size:11px}#monCard .mcAb td{font-size:12px;padding:1px 0}#monCard .mcAb small{color:#6a5040}
#monCard .mcL{margin:1px 0}#monCard .mcL b,#monCard .mcTop b{color:#7a1a10}
#monCard .mcL.weak{background:rgba(200,40,20,.12);border-radius:4px;padding:0 4px;margin:2px -4px}#monCard .mcL.res{background:rgba(60,90,140,.1);border-radius:4px;padding:0 4px;margin:2px -4px}
#monCard h4{margin:9px 0 3px;font:700 14px Cinzel,Georgia,serif;color:#7a1a10;border-bottom:1px solid #9a2a1a}
#monCard p{margin:4px 0}#monCard p b{font-style:italic}
#monCard .mcFoot{margin-top:8px;font-size:10px;color:#8a7460;text-align:right}
#monCard .mcX{position:absolute;right:8px;top:6px;border:0;background:none;font-size:20px;line-height:1;color:#7a1a10;cursor:pointer;padding:2px 6px}
#tokMenu input[list]{background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:5px 7px;font:inherit;min-width:0}
.vpanel .mInfo{margin-top:2px}`;
  document.head.appendChild(st);
}
/* ---------- v63: blood on the ground. A monster hit for 5 or more in one go leaves a blood splatter on its square (10 or more:
   a big one); a square only ever gets one. A bloodied creature (half HP or less, or marked Bloodied) leaves red footprints
   along the way it moves. Both stay until Reset, are kept with the session and game saves, and show on the TV and remote
   screens where the players can see them. ---------- */
V.gore = { s: [], f: [] };
// s: [level, col, row, big, seed, time]   f: [level, x, y, angle, kind, side, seed, size]
export const GORE = { seen: new Map(), ready: false, cache: new Map(), fc: new Map() };
export function goreClean(G) {
  const ok = (a) =>
    Array.isArray(a) && a.length >= 5 && a.slice(0, 5).every((v) => typeof v === 'number' && isFinite(v));
  return {
    s: G && Array.isArray(G.s) ? G.s.filter(ok).slice(0, 6000) : [],
    f: G && Array.isArray(G.f) ? G.f.filter(ok).slice(0, 12000) : [],
    g: G && Array.isArray(G.g) ? G.g.filter(ok).slice(0, 8000) : [], // TM1.0: ash and scorch (ground statuses)
  };
}
export function goreLoad(S) {
  V.gore = goreClean(S && S.gore);
  GORE.seen.clear();
  GORE.ready = false;
}
export function goreReset() {
  V.gore = { s: [], f: [], g: [] };
  GORE.seen.clear();
  GORE.ready = false;
}
export function goreSplat(t, big) {
  if (!V.loaded) return;
  const cells = tokCells(t).filter(([x, y]) => x >= 0 && y >= 0 && x < mapScene.cols && y < mapScene.rows),
    has = new Set(V.gore.s.filter((q) => q[0] === t.lv).map((q) => q[1] + ',' + q[2]));
  const free = cells.filter(([x, y]) => !has.has(x + ',' + y));
  if (!free.length) return;
  const c = free[Math.floor(Math.random() * free.length)];
  V.gore.s.push([t.lv, c[0], c[1], big ? 1 : 0, Math.floor(Math.random() * 1e6), Date.now()]);
}
export const GORE_WET = new Set([
  'water',
  'deepwater',
  'abyss',
  'sunken',
  'shallows',
  'pool',
  'sludge',
  'lava',
  'void',
  'open',
]);
export function goreKind(t) {
  const m = monOf(t);
  if (!m) return 0;
  const ty = m.t.split(' ')[0];
  if (/dragon|wyrmling|hydra|wyvern|lizard|croc|basilisk|behir|rex|triceratops|plesio/i.test(m.n) || ty === 'dragon')
    return 2;
  if (ty === 'beast' || ty === 'monstrosity')
    return /\b(spiders?|scorpion|beetles?|centipedes?|crab|snakes?|worm|octopus|shark|whale|fish|quippers?|frog|toad|bats?|eagle|hawk|owl|ravens?|vulture|wasps?|insects|rats)\b/i.test(
      m.n,
    )
      ? -1
      : 1;
  if (ty === 'ooze' || ty === 'elemental' || ty === 'plant' || ty === 'swarm') return -1;
  return 0;
}
// TM1.15.0: the DM's book monsters (his library's monsters/books.monsters.json, part D of tm1.15.0-plan.md) join the
// list: the picker, the search, the stat card and the monster slots all find them by name like the SRD's.
export async function addMonsters(M) {
  const D = await srdLoad();
  if (!D || !M) return 0;
  let n = 0;
  for (const [k, m] of Object.entries(M)) {
    if (!m || !m.n || D.m[k]) continue;
    D.m[k] = m;
    const nm = m.n.toLowerCase();
    if (!vs.SRDN.has(nm)) vs.SRDN.set(nm, k);
    n++;
  }
  const L = $('srdList');
  if (n && L) L.remove(), srdList();
  return n;
}
