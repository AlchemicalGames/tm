// Levels in the editor: the level list, stair links in the object card and the labels drawn on the map.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './area.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { lkAll, lkDn, lkSet, lkUp } from '../../shared/links.js';
import {
  LV_MAX,
  LV_MIN,
  commit,
  edGo,
  lvAdd,
  lvData,
  lvDialog,
  lvHas,
  lvLink,
  lvList,
  lvOk,
  lvPartner,
} from '../session.js';
import { $ } from './basics.js';
import { hitObj, render, toWorld } from './place.js';
import { view } from './scene.js';
import { setSel, syncSel } from './selection.js';
import { toast } from './settings.js';
import { lvLabel, lvName, lvNum } from './walls.js';
import { hidOK, isLink, mapScene } from '../../../engine/scene/index.js';
import { CELL, LINKS, SECRET_DOORS, STAMPS } from '../../../stamps/art/index.js';

/* ---------- v28: levels in the editor ---------- */
export function syncLvUI() {
  const box = $('lvList');
  if (!box) return;
  box.textContent = '';
  const L = lvList();
  for (const n of L) {
    const b = document.createElement('button');
    b.className = 'lvb' + (n === mapScene.cur ? ' on' : '');
    const nb = document.createElement('b'),
      sp = document.createElement('span');
    nb.textContent = lvNum(n);
    sp.textContent = lvName(n);
    b.append(nb, sp);
    b.title =
      n === mapScene.cur
        ? lvLabel(n) + ' (you are here). Click to rename or delete.'
        : 'Go to ' + lvLabel(n) + (n > mapScene.cur ? ' (Page Up)' : ' (Page Down)');
    b.setAttribute('aria-pressed', n === mapScene.cur);
    b.onclick = () => (n === mapScene.cur ? lvDialog(n) : edGo(n));
    box.appendChild(b);
  }
  $('lvUp').disabled = L[0] >= LV_MAX;
  $('lvDown').disabled = L.at(-1) <= LV_MIN;
}
export function lvStep(d) {
  const L = lvList(),
    i = L.indexOf(mapScene.cur),
    j = i - d;
  if (j >= 0 && j < L.length) edGo(L[j]);
  else
    toast(
      d > 0
        ? 'This is the top level. Use “+ up” to add one above.'
        : 'This is the bottom level. Use “+ down” to add one below.',
    );
}
/* stairs placed on the map: lead to the next level that way (made if needed), with matching stairs there */
export function lvDefTo(o) {
  const d = LINKS[o.type],
    c = mapScene.cur,
    a = d > 0 ? c + 1 : d < 0 ? c - 1 : c >= 0 ? c + 1 : c - 1,
    b = d > 0 ? c - 1 : d < 0 ? c + 1 : c >= 0 ? c - 1 : c + 1;
  return lvOk(a) ? a : lvOk(b) ? b : null;
}
export function lvPlaceTip(o) {
  lvPlaceTip.n = (lvPlaceTip.n || 0) + 1;
  if (lvPlaceTip.n > 2) return;
  toast(
    STAMPS[o.type].name +
      ' placed. To make it lead somewhere, select it and pick a level in Up leads and/or Down leads.',
  );
}
export function lvAutoLink(o) {
  const t = lvDefTo(o);
  if (t === null) return null;
  const r = lvLink(o, t);
  if (!r) return null;
  toast(
    STAMPS[o.type].name +
      ': leads to ' +
      lvLabel(t) +
      (r.made ? ' (new level)' : '') +
      '.' +
      (r.added ? ' Matching ' + STAMPS[r.pt].name.toLowerCase() + ' added there.' : '') +
      ' Double-click to go there; change it in the card.',
  );
  return r;
}
export function lvTravel(o, t) {
  if (!o) return;
  if (t === undefined) t = lkUp(o) ?? lkDn(o);
  if (t === undefined) return;
  if (!lvHas(t)) {
    toast('Level ' + lvNum(t) + ' doesn’t exist yet. Pick another level in the card.');
    return;
  }
  const at = lvPartner(o, t),
    q = at.type ? at : null;
  edGo(t, { x: at.x, y: at.y });
  if (q) {
    setSel(q);
    syncSel();
    render();
  }
}
export function fillTo(o) {
  const L = lvList(),
    cand = new Set(L);
  if (lvOk(L[0] + 1)) cand.add(L[0] + 1);
  if (lvOk(L.at(-1) - 1)) cand.add(L.at(-1) - 1);
  for (const t of lkAll(o)) cand.add(t);
  const all = [...cand].sort((a, b) => b - a),
    up = lkUp(o),
    dn = lkDn(o);
  const fill = (s, cur, ok, pre) => {
    s.textContent = '';
    const add = (v, t) => {
      const op = document.createElement('option');
      op.value = v;
      op.textContent = t;
      s.appendChild(op);
    };
    add('', 'None');
    for (const n of all) if (ok(n)) add(n, pre + lvNum(n) + ' · ' + lvName(n) + (lvHas(n) ? '' : ' (new level)'));
    s.value = cur === undefined ? '' : String(cur);
  };
  fill($('selTo'), up, (n) => n > mapScene.cur, '');
  fill($('selTo2'), dn, (n) => n < mapScene.cur, '');
  $('selGo').disabled = up === undefined;
  $('selGo2').disabled = dn === undefined;
}
export const lkPick = (up) => (e) => {
  if (!ed.sel) return;
  const v = e.target.value;
  if (v === '') {
    lkSet(ed.sel, up ? undefined : lkUp(ed.sel), up ? lkDn(ed.sel) : undefined);
    commit();
    syncSel();
    render();
    return;
  }
  const r = lvLink(ed.sel, +v);
  commit();
  syncSel();
  syncLvUI();
  render();
  if (r)
    toast(
      (up ? 'Leads up to ' : 'Leads down to ') +
        lvLabel(r.t) +
        (r.made ? ' (new level)' : '') +
        (r.added ? '. Matching ' + STAMPS[r.pt].name.toLowerCase() + ' added there.' : '.'),
    );
};
$('selTo').onchange = lkPick(true);
$('selTo2').onchange = lkPick(false);
$('selGo').onclick = () => {
  if (ed.sel) lvTravel(ed.sel, lkUp(ed.sel));
};
$('selGo2').onclick = () => {
  if (ed.sel) lvTravel(ed.sel, lkDn(ed.sel));
};
$('selSecret').onchange = (e) => {
  if (!ed.sel) return;
  if (e.target.checked) ed.sel.hid = 1;
  else delete ed.sel.hid;
  commit();
  render();
  toast(
    e.target.checked
      ? SECRET_DOORS.has(ed.sel.type)
        ? 'Secret door: looks like wall to the players until you reveal it in the viewer.'
        : hidOK(ed.sel)
          ? 'Hidden: the players can’t see it until they spot it. In the viewer, click its green magnifier box to reveal it.'
          : 'Secret: hidden from players until found.'
      : 'No longer secret.',
  );
};
$('selNm').oninput = (e) => {
  if (!ed.sel || ed.sel.type !== 'token') return;
  const v = e.target.value.trim().slice(0, 32);
  if (v) ed.sel.nm = v;
  else delete ed.sel.nm;
  render();
};
$('selNm').onchange = () => {
  if (ed.sel && ed.sel.type === 'token') commit();
};
$('lvUp').onclick = () => lvAdd(1);
$('lvDown').onclick = () => lvAdd(-1);
view.addEventListener('dblclick', (e) => {
  if (ed.playerMode || ed.tool !== 'select') return;
  const p = toWorld(e),
    o = hitObj(p);
  if (isLink(o) && lkAll(o).length) {
    const u = lkUp(o),
      d = lkDn(o);
    lvTravel(o, u !== undefined && d !== undefined ? (p.y < o.y ? u : d) : (u ?? d));
  }
});
/* editor-only overlay: the walls of the next level toward the surface (dashed blue), and where each stairway leads */
export const lvGhost = true;
export function lvUiDraw(g, s) {
  const adj = mapScene.cur > 0 ? mapScene.cur - 1 : mapScene.cur < 0 ? mapScene.cur + 1 : null,
    A = adj === null ? null : lvData(adj);
  if (A && lvGhost) {
    g.save();
    g.beginPath();
    let n = 0;
    for (const o of A.objects) {
      const d = STAMPS[o.type];
      if (!d || !d.wall) continue;
      const a = (o.rot * Math.PI) / 180,
        hl = (d.w * (o.len || 1) * o.scale * CELL) / 2;
      g.moveTo(o.x - Math.cos(a) * hl, o.y - Math.sin(a) * hl);
      g.lineTo(o.x + Math.cos(a) * hl, o.y + Math.sin(a) * hl);
      n++;
    }
    if (n) {
      g.strokeStyle = 'rgba(140,190,255,.45)';
      g.lineWidth = Math.max(2 / s, CELL * 0.05);
      g.setLineDash([9 / s, 6 / s]);
      g.lineCap = 'butt';
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();
  }
  if (s * CELL < 16) return;
  g.save();
  g.font = '600 ' + 10.5 / s + 'px "IBM Plex Sans",system-ui,sans-serif';
  g.textBaseline = 'middle';
  for (const o of mapScene.objects) {
    if (!isLink(o) || !lkAll(o).length) continue;
    const T = [lkUp(o), lkDn(o)].filter((t) => t !== undefined),
      bad = T.some((t) => !lvHas(t)),
      txt =
        T.map((t) => (t > mapScene.cur ? '▲' : '▼') + lvNum(t)).join(' ') +
        (bad ? ' missing' : '') +
        (o.hid ? ' secret' : ''),
      d = STAMPS[o.type],
      w = g.measureText(txt).width + 8 / s,
      h = 15 / s,
      x = o.x + d.w * o.scale * CELL * 0.5 - w * 0.6,
      y = o.y - d.h * o.scale * CELL * 0.5 - h * 0.4;
    g.fillStyle = bad ? 'rgba(90,30,24,.9)' : 'rgba(22,24,30,.88)';
    g.strokeStyle = bad ? '#ff8a70' : '#c99a4b';
    g.lineWidth = 1 / s;
    g.beginPath();
    g.roundRect(x, y, w, h, 4 / s);
    g.fill();
    g.stroke();
    g.fillStyle = '#f3dcab';
    g.fillText(txt, x + 4 / s, y + h / 2 + 0.5 / s);
  }
  for (const o of mapScene.objects) {
    if (!o.hid || !SECRET_DOORS.has(o.type)) continue;
    const txt = 'secret door',
      w = g.measureText(txt).width + 8 / s,
      h = 15 / s,
      x = o.x - w / 2,
      y = o.y - h - CELL * 0.22;
    g.fillStyle = 'rgba(40,22,66,.9)';
    g.strokeStyle = '#b896ff';
    g.lineWidth = 1 / s;
    g.beginPath();
    g.roundRect(x, y, w, h, 4 / s);
    g.fill();
    g.stroke();
    g.fillStyle = '#e6dbff';
    g.fillText(txt, x + 4 / s, y + h / 2 + 0.5 / s);
  }
  g.restore();
}
