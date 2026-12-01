// Token pictures, combat and the initiative queue, trimming at the map edge, animals under crowns and roofs.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tv-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { nextFrame } from '../frame.js';
import { RP, RPS, RS, rpInitPrompt, rpSend } from '../net-link.js';
import { $, PICS, view } from './basics.js';
import { picKey } from './monsters.js';
import { V, bldSeen, roofUp, stampRoofUp, stampSeen } from './rooms.js';
import { draw } from './screen-2.js';
import { vScratch } from './screen.js';
import { toast } from './session.js';
import { KIND, mkEl, tokById, tokInitials, tokPlayers } from './tokens.js';
import { renderTokPanel } from './tv-2.js';
import { tvPush } from './tv.js';
import { WL_BIG, tintCtx, wlArt, wlRippleArt } from './wildlife-5.js';
import { WL } from './wildlife.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

/* ---------- v60: Remote screens. Ticking Remote screens in the TV panel makes this DM window a host (PeerJS);
   players open <app>#join=<code>, make a character (name + optional picture) and get a party token.
   The DM viewer is the only authority: players send requests, the DM window checks and applies them and sends
   everyone the result. Players get a FILTERED copy of the map and state: no trap triggers (until sprung), no
   Party start (kept only on levels with a cave entrance, where it decides the cave side), no monster/NPC stamps,
   no unfound hidden objects or secret stairs; unfound secret doors are sent as the wall they sit in; only the
   tokens and spell areas the players can see. Each message that goes to the TV also goes to every remote
   player after this filtering (tvSend \u2192 rsFwd); the remote page reuses the TV renderer (ROLE 'tv' + RP). ---------- */
export const TME_VER = '63';
// pictures: one per token, kept in PICS (token id \u2192 data URL), sent once to the TV and each player, never saved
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
/* ---------- v61: combat & the initiative tracker. Start combat (Tokens panel): remote players are asked for their
   initiative, party tokens at the table get a box on the DM screen, every monster/NPC rolls its own 1\u201320. Hidden
   monsters roll but stay out of the queue (and off every players' screen) until they're seen. A queue of round
   token icons across the top of every screen: whoever's turn it is on the left, larger; End turn sends them to the
   far right. Ties are settled at random once. Monsters placed or revealed mid-combat join where their number belongs. ---------- */
export const CB = { on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map(), rx: null };
export const cbCmp = (a, b) => b.init - a.init || b.tb - a.tb;
export const cbRoll = () => 1 + Math.floor(Math.random() * 20);
export const cbVis = (t) => t.lv === mapScene.cur && tokPlayers(t);
export const cbRemote = (id) => RS && [...RS.pl.values()].find((p) => p.tok === id);
export const cbTracked = (id) => CB.ord.some((e) => e.id === id) || CB.wait.some((e) => e.id === id) || CB.need.has(id);
export const cbDead = (t) => (t.cond || []).includes('dead');
export function cbStart() {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  Object.assign(CB, { on: true, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map() });
  for (const t of V.tokens) {
    if (cbDead(t)) continue;
    if (t.lv !== mapScene.cur && !cbRemote(t.id)) continue;
    if (t.k === 'p') CB.need.set(t.id, 1);
    else {
      const e = { id: t.id, init: cbRoll(), tb: Math.random() };
      (cbVis(t) ? CB.ord : CB.wait).push(e);
    }
  }
  if (!CB.need.size) cbGo();
  cbChanged();
  toast(
    CB.need.size
      ? 'Combat started. Waiting for initiative rolls; type the table players\u2019 rolls in the box at the top.'
      : 'Combat started.',
  );
}
export function cbGo() {
  CB.started = true;
  CB.ord.sort(cbCmp);
  CB.pos = 0;
  CB.round = 1;
}
export function cbInsert(e) {
  if (!CB.started) {
    CB.ord.push(e);
    return;
  }
  let j = CB.ord.findIndex((o) => cbCmp(e, o) < 0);
  if (j < 0) j = CB.ord.length;
  CB.ord.splice(j, 0, e);
  if (CB.ord.length > 1 && j <= CB.pos) CB.pos++;
}
export function cbInit(id, v) {
  if (!CB.on || !CB.need.has(id)) return;
  v = Math.round(+v);
  if (!isFinite(v)) return;
  v = Math.max(-10, Math.min(60, v));
  CB.need.delete(id);
  cbInsert({ id, init: v, tb: Math.random() });
  if (!CB.started && !CB.need.size) cbGo();
  cbChanged();
}
export function cbStartNow() {
  if (CB.on && !CB.started) {
    cbGo();
    cbChanged();
  }
}
export function cbEndCombat() {
  Object.assign(CB, { on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map() });
  cbChanged();
  toast('Combat over.');
}
export function cbNext() {
  if (!CB.started || !CB.ord.length) return;
  CB.pos++;
  if (CB.pos >= CB.ord.length) {
    CB.pos = 0;
    CB.round++;
  }
  cbChanged();
}
// keep the queue in step with the map: gone tokens leave, new monsters roll, hidden ones join once seen
export function cbSync() {
  if (vs.ROLE !== 'dm' || !CB.on || !V.loaded) return;
  const ids = new Set(V.tokens.map((t) => t.id));
  let ch = false;
  const gone = (id) => {
    if (!ids.has(id)) return true;
    const t = tokById(id);
    return t.k !== 'p' && cbDead(t);
  };
  for (let j = CB.ord.length - 1; j >= 0; j--) {
    if (gone(CB.ord[j].id)) {
      CB.ord.splice(j, 1);
      if (j < CB.pos) CB.pos--;
      ch = true;
    }
  }
  if (CB.pos >= CB.ord.length) CB.pos = 0;
  CB.wait = CB.wait.filter((e) => !gone(e.id));
  for (const id of [...CB.need.keys()]) if (!ids.has(id)) CB.need.delete(id);
  for (const t of V.tokens) {
    if (cbTracked(t.id) || cbDead(t)) continue;
    if (t.lv !== mapScene.cur && !cbRemote(t.id)) continue;
    ch = true;
    if (t.k === 'p') CB.need.set(t.id, 1);
    else {
      const e = { id: t.id, init: cbRoll(), tb: Math.random() };
      if (cbVis(t)) cbInsert(e);
      else CB.wait.push(e);
    }
  }
  for (const e of CB.wait.slice()) {
    const t = tokById(e.id);
    if (t && cbVis(t)) {
      CB.wait = CB.wait.filter((q) => q !== e);
      cbInsert(e);
      ch = true;
    }
  }
  if (!CB.started && CB.on && !CB.need.size) {
    cbGo();
    ch = true;
  }
  if (ch) cbRender();
}
export function cbChanged() {
  cbSync();
  cbRender();
  if (vs.ROLE === 'dm') {
    tvPush();
    if (!$('tokPanel').hidden) renderTokPanel();
  }
}
// what every screen gets: the queue in turn order (current first), no hidden monsters, no numbers
export function cbPub() {
  if (!CB.on) return null;
  const n = CB.ord.length,
    q = [];
  if (CB.started)
    for (let k = 0; k < n; k++) {
      const e = CB.ord[(CB.pos + k) % n],
        t = tokById(e.id);
      if (t)
        q.push({
          id: t.id,
          nm: t.nm || '',
          k: t.k,
          col: t.col || null,
          pic: t.pic ? 1 : 0,
          mk: (picKey(t) || '').slice(3) || undefined,
        });
    }
  return { st: CB.started ? 1 : 0, r: CB.round, q, need: [...CB.need.keys()] };
}
export function cbRecv(c) {
  CB.rx = c || null;
  cbRender();
}
export function cbAv(e, big) {
  const d = mkEl('div', 'cbI' + (big ? ' cur' : ''));
  const K = KIND[e.k] || KIND.m,
    pic = PICS.get(e.id) || (e.mk && PICS.get('mp:' + e.mk));
  d.style.background = e.col || K.col;
  d.style.borderColor = K.ring;
  if (pic) {
    const im = document.createElement('img');
    im.src = pic;
    im.alt = '';
    d.append(im);
  } else d.append(mkEl('span', null, tokInitials(e.nm)));
  d.title = e.nm;
  d.dataset.id = e.id;
  return d;
}
export function cbRender() {
  let B = $('cbBar');
  const dm = vs.ROLE === 'dm',
    P = dm ? cbPub() : CB.rx;
  if (!B) {
    B = mkEl('div');
    B.id = 'cbBar';
    document.body.appendChild(B);
  }
  const show = !!(P && (P.st || dm));
  B.hidden = !show;
  document.body.classList.toggle('cbOn', show);
  if (RP) rpInitPrompt(P);
  if (!show) {
    B.textContent = '';
    if (dm) cbDlg(null);
    return;
  }
  const before = new Map();
  if (!dm) for (const el of B.querySelectorAll('.cbI')) before.set(el.dataset.id, el.getBoundingClientRect().left);
  B.textContent = '';
  const row = mkEl('div', 'cbRow');
  if (P.st) {
    const rd = mkEl('div', 'cbRd', (dm ? '' : '') + 'Round ' + P.r);
    row.append(rd);
    P.q.forEach((e, k) => {
      const d = cbAv(e, k === 0);
      if (dm) {
        const E = CB.ord.find((q) => q.id === e.id);
        if (E) {
          const b = mkEl('b', 'cbN', String(E.init));
          d.append(b);
        }
      }
      row.append(d);
    });
    const cur = P.q[0];
    const nm = mkEl('div', 'cbNm', cur ? cur.nm + (dm || !RP || cur.id !== RPS.tok ? '' : ' (you)') : '');
    B.append(row, nm);
    if (dm) {
      const eb = mkEl('button', 'cbBtn', 'End turn');
      eb.title = 'End ' + (cur ? cur.nm : 'this') + '\u2019s turn';
      eb.onclick = cbNext;
      row.append(eb);
      if (CB.wait.length) {
        const w = mkEl('div', 'cbWait');
        w.append(mkEl('span', null, 'Hidden:'));
        for (const e of CB.wait.slice().sort(cbCmp)) {
          const t = tokById(e.id);
          if (!t) continue;
          const a = cbAv({ id: t.id, nm: t.nm, k: t.k, col: t.col }, false);
          a.append(mkEl('b', 'cbN', String(e.init)));
          a.title = t.nm + ' (hidden, rolled ' + e.init + ')';
          w.append(a);
        }
        B.append(w);
      }
    } else if (RP && cur && cur.id === RPS.tok) {
      const eb = mkEl('button', 'cbBtn', 'End turn');
      eb.onclick = () => {
        rpSend({ t: 'endturn' });
        eb.disabled = true;
      };
      row.append(eb);
    }
  } else {
    row.append(mkEl('div', 'cbRd', 'Rolling initiative\u2026'));
    B.append(row);
  }
  if (dm) cbDlg(P);
  if (before.size && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    for (const el of B.querySelectorAll('.cbI')) {
      const x0 = before.get(el.dataset.id);
      if (x0 === undefined) continue;
      const dx = x0 - el.getBoundingClientRect().left;
      if (Math.abs(dx) > 1) {
        el.style.transition = 'none';
        el.style.transform = `translateX(${dx}px)`;
        nextFrame(() => {
          el.style.transition = 'transform .35s ease';
          el.style.transform = '';
        });
      }
    }
}
// DM: who still needs an initiative number (table players: type their roll; remote players: theirs comes in, or type it)
export function cbDlg(P) {
  let D = $('cbDlg');
  if (!P || !CB.need.size) {
    if (D) D.hidden = true;
    return;
  }
  if (!D) {
    D = mkEl('div');
    D.id = 'cbDlg';
    document.body.appendChild(D);
  }
  D.hidden = false;
  if (D.contains(document.activeElement)) return;
  D.textContent = '';
  D.append(mkEl('h3', null, 'Initiative'));
  for (const id of CB.need.keys()) {
    const t = tokById(id);
    if (!t) continue;
    const r = mkEl('div', 'cbNeed'),
      rp = cbRemote(id),
      inp = mkEl('input');
    inp.type = 'number';
    inp.min = -10;
    inp.max = 60;
    inp.placeholder = rp ? '\u2026' : 'roll';
    inp.setAttribute('aria-label', 'Initiative for ' + t.nm);
    inp.onkeydown = (e) => {
      if (e.key === 'Enter' && inp.value !== '') cbInit(id, inp.value);
    };
    inp.onchange = () => {
      if (inp.value !== '') cbInit(id, inp.value);
    };
    r.append(mkEl('span', null, t.nm + (rp ? ' (asked on their screen)' : '')), inp);
    D.append(r);
  }
  const a = mkEl('div', 'row');
  if (!CB.started) {
    const sn = mkEl('button', 'sm primary', 'Start now');
    sn.title = 'Start without the missing rolls; they join when their number comes in';
    sn.onclick = cbStartNow;
    a.append(sn);
  }
  const ec = mkEl('button', 'sm', 'End combat');
  ec.onclick = cbEndCombat;
  a.append(ec);
  D.append(a);
}
// the Start / End combat row at the top of the Tokens panel
export function cbPanelRow(P) {
  const r = mkEl('div', 'row');
  const b = mkEl('button', 'sm ' + (CB.on ? '' : 'primary'), CB.on ? 'End combat' : 'Start combat');
  b.onclick = () => {
    if (CB.on) cbEndCombat();
    else cbStart();
    renderTokPanel();
  };
  r.append(
    b,
    mkEl(
      'span',
      'hint',
      CB.on
        ? CB.started
          ? 'Round ' + CB.round
          : 'Waiting for initiative\u2026'
        : 'Everyone rolls initiative; the turn order shows at the top of every screen.',
    ),
  );
  P.append(mkEl('h2', null, 'Combat'), r);
}
{
  const st = document.createElement('style');
  st.textContent = `
#cbBar{position:fixed;left:50%;top:10px;transform:translateX(-50%);width:max-content;z-index:8;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;font:13px 'IBM Plex Sans',system-ui,sans-serif;color:#f3dcab;max-width:96vw}
body:not(.tv) #cbBar{top:64px}
#cbBar .cbRow{display:flex;align-items:center;gap:6px;background:rgba(20,22,28,.86);border:1px solid #3a4150;border-radius:40px;padding:5px 10px;pointer-events:auto;overflow-x:auto;max-width:96vw}
#cbBar .cbRd{font-weight:600;white-space:nowrap;margin-right:4px;color:#c9c3b2}
#cbBar .cbI{position:relative;flex:none;width:34px;height:34px;border-radius:50%;border:2.5px solid #e8f5d8;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff8ea;font-weight:700;font-size:12px;box-shadow:0 0 0 1.5px #14110c}
#cbBar .cbI.cur{width:50px;height:50px;font-size:16px;box-shadow:0 0 0 2px #14110c,0 0 0 5px #f3c76a,0 0 14px #f3c76a;margin-right:6px}
#cbBar .cbI img{width:100%;height:100%;object-fit:cover}
#cbBar .cbN{position:absolute;right:-2px;bottom:-2px;background:#14110c;color:#f3dcab;font-size:10px;line-height:1;padding:2px 3px;border-radius:6px}
#cbBar .cbNm{background:rgba(20,22,28,.86);border-radius:8px;padding:2px 10px;font-weight:600}
#cbBar .cbBtn{pointer-events:auto;font:600 13px 'IBM Plex Sans',system-ui,sans-serif;padding:8px 14px;border-radius:20px;border:1px solid #c99a4b;background:#c99a4b;color:#1a1408;cursor:pointer;white-space:nowrap;margin-left:6px}
#cbBar .cbWait{display:flex;align-items:center;gap:5px;opacity:.55;pointer-events:auto;font-size:12px}#cbBar .cbWait .cbI{width:24px;height:24px;font-size:9px}
#cbDlg{position:fixed;top:140px;left:50%;transform:translateX(-50%);z-index:9;background:#1c1f26;border:1px solid #323845;border-radius:10px;padding:10px 14px;color:#e6e2d6;font:13px 'IBM Plex Sans',system-ui,sans-serif;min-width:260px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#cbDlg h3{margin:0 0 8px;font:600 15px Cinzel,Georgia,serif;color:#f3dcab}#cbDlg .cbNeed{display:flex;align-items:center;gap:8px;justify-content:space-between;margin:4px 0}#cbDlg input{width:64px;font:inherit;padding:4px 6px;border-radius:6px;border:1px solid #3a4150;background:#12141a;color:#fff}
#cbDlg .row{display:flex;gap:6px;margin-top:8px}`;
  document.head.appendChild(st);
}
/* ---------- v61: trees, roofs and anything else that hangs over the map edge are trimmed at the border ---------- */
export function edgeMask(g, s, dpr, shx, shy) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const x0 = vs.panX * dpr + shx,
    y0 = vs.panY * dpr + shy,
    x1 = x0 + mapScene.cols * CELL * s,
    y1 = y0 + mapScene.rows * CELL * s,
    W = view.width,
    H = view.height;
  g.globalAlpha = 1;
  g.fillStyle = '#000';
  if (x0 > 0) g.fillRect(0, 0, x0, H);
  if (x1 < W) g.fillRect(x1, 0, W - x1, H);
  if (y0 > 0) g.fillRect(0, 0, W, y0);
  if (y1 < H) g.fillRect(0, y1, W, H - y1);
}
/* ---------- v61: animals are covered by tree crowns and roofs where they overlap them (not just when their middle is underneath).
   Walking, swimming and grazing animals are drawn on their own layer and the crowns / roofs / boats are cut out of it;
   birds perched in trees or on roofs, and anything flying, stay on top. ---------- */
vs.WLR = { key: '', c: null };
export function wlRoofMask(M) {
  if (!vs.RG || !V.dark) return null;
  const on = [];
  vs.RG.buildings.forEach((b, bi) => {
    if (roofUp(bi) && bldSeen(bi)) on.push(bi);
  });
  const rs =
    mapScene.roofs !== false
      ? mapScene.objects.filter((o) => STAMPS[o.type] && STAMPS[o.type].roof && stampRoofUp(o) && stampSeen(o))
      : [];
  if (!on.length && !rs.length) return null;
  const key = M.sig + '|' + on.join(',') + '|' + rs.length + '|' + vs.RG.nR;
  if (vs.WLR.key === key && vs.WLR.c && vs.WLR.rg === vs.RG) return vs.WLR.c;
  const c = document.createElement('canvas');
  c.width = M.W;
  c.height = M.Hh;
  const g = c.getContext('2d'),
    k = M.k,
    e = CELL * 0.18;
  g.fillStyle = '#000';
  for (const bi of on)
    for (const q of vs.RG.buildings[bi].cells || []) {
      const x = Array.isArray(q) ? q[0] : q.x,
        y = Array.isArray(q) ? q[1] : q.y;
      g.fillRect((x * CELL - e) * k, (y * CELL - e) * k, (CELL + 2 * e) * k, (CELL + 2 * e) * k);
    }
  for (const o of rs) {
    const d = STAMPS[o.type];
    g.save();
    g.translate(o.x * k, o.y * k);
    g.rotate((o.rot * Math.PI) / 180);
    const w = d.w * o.scale * CELL * (o.len || 1) * k,
      h = d.h * o.scale * CELL * k;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  const a = g.getImageData(0, 0, c.width, c.height).data,
    bit = new Uint8Array(c.width * c.height);
  for (let i = 3, j = 0; i < a.length; i += 4, j++) bit[j] = a[i] > 150 ? 1 : 0;
  c.bit = bit;
  vs.WLR = { key, c, rg: vs.RG };
  return c;
}
// each animal that overlaps a crown / roof / boat is drawn on a small canvas with the cover cut out; the rest straight onto the screen
export function wlLayer(g, name, list, keys, roof, s, dpr, shx, shy, now, ripples) {
  const M = WL.masks && WL.masks.sig === WL.sig ? WL.masks : null;
  g.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  if (ripples) for (const c of ripples) wlRippleArt(g, c);
  if (!list.length) return;
  if (!M) {
    for (const c of list) wlArt(g, c, now);
    return;
  }
  const R = roof ? wlRoofMask(M) : null,
    masks = keys.map((k) => M[k]).filter(Boolean);
  if (R) masks.push(R);
  const k = M.k,
    MW = M.W,
    MH = M.Hh;
  for (const c of list) {
    const r = CELL * (WL_BIG.has(c.k) ? 0.95 : 0.4) * (c.sc || 1),
      x0 = Math.max(0, Math.floor((c.x - r) * k)),
      y0 = Math.max(0, Math.floor((c.y - r) * k)),
      x1 = Math.min(MW - 1, Math.ceil((c.x + r) * k)),
      y1 = Math.min(MH - 1, Math.ceil((c.y + r) * k));
    let cov = 0,
      tot = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        tot++;
        const j = y * MW + x;
        for (const m of masks)
          if (m.bit[j]) {
            cov++;
            break;
          }
      }
    if (!cov) {
      wlArt(g, c, now);
      continue;
    }
    if (cov === tot) continue;
    // TM0.4.1 (speed): one scratch canvas per 32 px size step, reused (v63 resized one canvas for every animal, every frame)
    const px = Math.ceil(2 * r * s) + 2,
      B = Math.ceil(px / 32) * 32,
      C = vScratch(name + B, B, B),
      x = C.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.clearRect(0, 0, px, px);
    const ox = (c.x - r) * s,
      oy = (c.y - r) * s;
    x.setTransform(s, 0, 0, s, -(c.x - r) * s, -(c.y - r) * s);
    wlArt(vs.WLTINT ? tintCtx(x, vs.WLTINT) : x, c, now); // TM0.4.1: tinted like the creatures drawn on the screen
    x.globalCompositeOperation = 'destination-out';
    for (const m of masks)
      x.drawImage(m, (c.x - r) * k, (c.y - r) * k, 2 * r * k, 2 * r * k, c.x - r, c.y - r, 2 * r, 2 * r);
    x.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(C, 0, 0, px, px, ox + vs.panX * dpr + shx, oy + vs.panY * dpr + shy, px, px);
    g.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  }
}
