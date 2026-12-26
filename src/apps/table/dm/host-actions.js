// Remote screens on the DM table, what players do: the remote panel, handing out tokens, players on other levels, and
// a player's requests (moving, doors, chests, items, travel, spell areas), each checked here before it is applied.
import { lvNum } from '../../shared/links.js';
import { campaignId, prefs } from '../prefs.js';
import { themeHex } from '../../../ui/play-look.js';
// The join gate loads when a player first joins or the remote panel shows (not on the table's first load)
const forgetLetIn = () => prefs.setItem('remote-ok', '{}');
addEventListener('tm1:endsession', forgetLetIn); // dnd's End session (dm-live.js)
import { linkRemote } from '../net-link.js';
import {
  RS,
  rsAll,
  rsFwd,
  rsLink,
  rsLoad,
  rsLvOf,
  rsOn,
  rsOwned,
  rsRemove,
  rsRoster,
  rsSave,
  rsStart,
  rsState,
  rsStop,
  rsTo,
  rsToLv,
  rsWelcome,
} from './host.js';
import { currentMap, lvFogNow, lvPartner } from '../session.js';
import {
  $,
  CHESTS,
  CLICK,
  DMGC,
  FX,
  PICS,
  PRUL,
  SHAPES,
  V,
  addPing,
  addScar,
  buildRegions,
  cbInit,
  cbNext,
  cellVisible,
  computeVisible,
  confirmTwice,
  doorShown,
  draw,
  freeSpots,
  fxFire,
  fxSound,
  linkTarget,
  mkEl,
  pingSfx,
  refreshState,
  regionAt,
  removeScar,
  renderTplPanel,
  secretHid,
  snapTok,
  firstLit,
  toast,
  toggleChest,
  toggleDoor,
  tokById,
  tokCells,
  tokChanged,
  tokId,
  tokInitials,
  tvSend,
  vLvGet,
  vLvPut,
  viewRect,
  scr,
  board,
} from '../table.js';
import { levelCells, touchFog } from '../../../engine/level-scene.js';
import { isLink, isSolidCell, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

export function rsRosterAll() {
  for (const ctx of RS.lob) {
    if (ctx.pl || !ctx.c.open) {
      RS.lob.delete(ctx);
      continue;
    }
    rsRoster(ctx, null);
  }
}
setInterval(() => {
  if (scr.ROLE === 'dm' && RS.on && RS.lob.size) rsRosterAll();
}, 2000);
setInterval(() => {
  if (scr.ROLE !== 'dm' || !RS.on) return;
  const now = Date.now();
  let ch = false;
  for (const p of RS.pl.values()) {
    if (!p.on) continue;
    rsTo(p, { t: 'hb' });
    if (now - p.last > 16000 && !RS.away.has(p.tok)) {
      RS.away.add(p.tok);
      ch = true;
    }
  }
  if (ch) {
    rsSyncUI();
    draw();
  }
}, 5000);
export function rsSyncUI(roster = false) {
  if (roster === true) rsRosterAll(); // a join setting changed: the join screens waiting get it now
  const ck = $('rsChk');
  if (!ck) return;
  ck.checked = RS.on;
  $('rsBox').hidden = !RS.on;
  if (!RS.on) return;
  $('rsLink').value = rsLink();
  $('rsStat').textContent = RS.stat || 'Works while this window stays open.';
  if (RS.on) import('./host-gate.js').then((m) => m.gateUI($('rsBox'), RS.code, rsSyncUI)); // Ask before letting players in, who's waiting, Blocked (n)
  const L = $('rsList');
  L.textContent = '';
  const ps = [...RS.pl.values()].filter((p) => p.on || (p.tok && tokById(p.tok)));
  L.hidden = !ps.length;
  for (const p of ps) {
    const row = mkEl('div', 'rsP'),
      av = mkEl('span', 'rsAv'),
      d = PICS.get(p.tok);
    if (d) {
      const im = document.createElement('img');
      im.src = d;
      im.alt = '';
      av.appendChild(im);
    } else av.textContent = tokInitials(p.name);
    const live = p.on && !RS.away.has(p.tok),
      dot = mkEl('span', 'rsDot' + (live ? ' on' : ''));
    dot.title = live ? 'Connected' : 'Disconnected';
    const pl = rsLvOf(p),
      nm = mkEl('span', 'rsNm', p.name + (V.loaded && pl !== mapScene.cur ? ' \u00b7 level ' + lvNum(pl) : '')),
      rm = mkEl('button', 'sm', 'Remove');
    rm.title = 'Disconnect ' + p.name + ' and take their token off the map';
    rm.onclick = () => {
      if (!confirmTwice(rm, 'Click again to remove')) return;
      rsRemove(p);
    };
    // Hand a joined player a party token (an in-person character, or the one they had before)
    const free = V.loaded && p.on ? V.tokens.filter((t) => t.k === 'p' && t.id !== p.tok && !rsOwned(t.id, p)) : [];
    if (free.length) {
      const sel = mkEl('select', 'sm');
      sel.title = 'Give ' + p.name + ' another party token to play';
      sel.style.maxWidth = '9em';
      sel.append(new Option('Token…', ''), ...free.map((t) => new Option(String(t.nm || 'Unnamed').slice(0, 32), t.id)));
      sel.onchange = () => sel.value && rsGive(p, sel.value);
      row.append(av, dot, nm, sel, rm);
    } else row.append(av, dot, nm, rm);
    L.appendChild(row);
  }
}
/** The DM gives a player a party token; their own empty one (no character) goes. */
export function rsGive(p, id) {
  const t = tokById(id);
  if (!t || t.k !== 'p') return;
  for (const q of RS.pl.values())
    if (q !== p && q.tok === id) {
      q.tok = null;
      RS.away.delete(id);
      rsTo(q, { t: 'saveEnd', sid: '*' }); // what it was asked is somebody else's to answer now
    }
  const was = p.tok && tokById(p.tok);
  if (was && !was.ch) {
    V.tokens = V.tokens.filter((x) => x !== was);
    PICS.delete(was.id);
  }
  RS.away.delete(p.tok);
  p.tok = id;
  p.name = String(t.nm || p.name).slice(0, 24);
  rsWelcome(p);
  rsSave();
  tokChanged();
  rsSyncUI();
  rsRosterAll();
  draw();
  toast(p.name + ' now plays ' + (t.nm || 'that token') + '.');
}
// Code: just the join code (players paste it into Join a table on the home page)
export function rsCopy(code) {
  const v = code === true ? RS.code : rsLink(),
    ok = () => toast(code === true ? 'Code copied. Players paste it into Join a table on the home page.' : 'Link copied. Send it to your players.');
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(v).then(ok, () => {
      $('rsLink').select();
      try {
        document.execCommand('copy');
        ok();
      } catch { /* closed or gone: nothing to do */ }
    });
  else {
    $('rsLink').select();
    try {
      document.execCommand('copy');
      ok();
    } catch { /* closed or gone: nothing to do */ }
  }
}
export function rsBootDm() {
  const ck = $('rsChk');
  if (!ck) return;
  ck.onchange = (e) => {
    if (e.target.checked) {
      rsStart(true);
      toast('Remote screens on. Copy the link and send it to your players.');
    } else {
      rsStop('ended');
      toast('Remote screens off. Everyone was disconnected and the link no longer works.');
    }
  };
  $('rsCopy').onclick = () => rsCopy();
  if ($('rsCode')) $('rsCode').onclick = () => rsCopy(true);
  $('rsLink').onfocus = (e) => e.target.select();
  $('rsBring').onclick = () => {
    if (!V.loaded) return;
    rsAll({ t: 'goto', r: viewRect(), lv: mapScene.cur, bring: 1 });
    toast('Moved every remote screen to your view.');
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && rsOn() && RS.hidAt && !RS.hidTold) {
      RS.hidTold = 1;
      toast('Keep this tab visible during remote play: browsers slow down hidden tabs.');
    }
    if (document.hidden) RS.hidAt = Date.now();
  });
  $('rsNew').onclick = () => {
    if (!confirmTwice($('rsNew'), 'Click again: everyone is disconnected')) return;
    rsStop('newlink');
    forgetLetIn(); // Everyone asks again with the new link
    rsStart(true);
    toast('New link made. Everyone was disconnected; send them the new link.');
  };
  const sv = rsLoad();
  if (sv.on && sv.code) rsStart(false);
  else rsSyncUI();
}
/* ---------- Other levels. A remote player can be on a different level from the DM. To answer questions about
   that level (what can the players there see, which room do the stairs arrive in) the DM window briefly swaps that
   level in, works it out and swaps its own level back, all in one go with nothing drawn in between. ---------- */
export let RS_CUR = null;
// the DM's own level while another level is swapped in
// (`at`: where a token arrives, when it is the first to go there)
export function rsWith(n, fn, save, at) {
  if (n === mapScene.cur) return fn();
  const M = currentMap(),
    d = M.levels.get(n);
  if (!d) return undefined;
  const cur = mapScene.cur,
    K = ['bg', 'terrain', 'elev', 'mood', 'objects', 'fogOn', 'cur'],
    VK = ['vis', 'dim', 'found', 'open', 'entered', 'seen', 'manual', 'sprung', 'seed'],
    S0 = {},
    V0 = {},
    F0 = sceneVars.fogRev,
    FV = sceneVars.fogVer,
    TV0 = sceneVars.terrVer,
    RG0 = board.rooms;
  for (const k of K) S0[k] = mapScene[k];
  for (const k of VK) V0[k] = V[k];
  const was = RS_CUR; // one level swapped in from inside another
  try {
    RS_CUR = was ?? cur;
    const c = levelCells(M, n);
    Object.assign(mapScene, {
      bg: d.bg,
      terrain: c.terrain,
      elev: c.elev,
      mood: d.mood,
      objects: d.objects,
      fogOn: d.fogDefault,
      cur: n,
    });
    sceneVars.terrVer = c.terrVer;
    sceneVars.fogRev = new Set(lvFogNow(n) || c.fog);
    buildRegions();
    V.found = new Set();
    V.sprung = new Set();
    V.seed = new Map();
    V.open = new Set();
    V.seen = new Set();
    V.entered = new Set();
    V.manual = firstLit(at);
    const L = V.lvs && V.lvs[n];
    if (L) vLvPut(L);
    computeVisible();
    const r = fn();
    if (save) {
      V.lvs = V.lvs || {};
      V.lvs[n] = vLvGet();
    }
    return r;
  } finally {
    RS_CUR = was;
    const fc = sceneVars.fogVer !== FV;
    Object.assign(mapScene, S0);
    sceneVars.fogRev = F0;
    sceneVars.fogVer = FV;
    sceneVars.terrVer = TV0;
    board.rooms = RG0;
    for (const k of VK) V[k] = V0[k];
    if (fc) touchFog();
  }
}
// the players' state for level n (the DM's own level comes straight from the live state)
export function rsLvState(n, S) {
  if (n === mapScene.cur) return rsState(S);
  return rsWith(n, () =>
    rsState({
      ...S,
      lvl: n,
      found: [...V.found],
      open: [...V.open],
      sprung: [...V.sprung],
      seeds: [...V.seed],
      entered: [...V.entered],
      seen: [...V.seen],
      manual: [...V.manual],
      fog: mapScene.fogOn ? [...sceneVars.fogRev] : null,
    }),
  );
}
// player object index \u2192 DM object index, per level
export function rsInv(n) {
  const F = RS.fm;
  if (!F || !F.idx[n]) return null;
  F.inv = F.inv || {};
  if (!F.inv[n]) {
    const m = new Map();
    for (const [i, j] of F.idx[n]) m.set(j, i);
    F.inv[n] = m;
  }
  return F.inv[n];
}
// Table rule: players only open, close or use something when their token is right next to it
export function rsReach(t, o, edge) {
  const cells = tokCells(t),
    d = STAMPS[o.type],
    a = (o.rot * Math.PI) / 180,
    ca = Math.cos(a),
    sa = Math.sin(a);
  if (edge) {
    const hl = ((d.w || 1) * (o.len || 1) * o.scale * CELL) / 2,
      ax = o.x - ca * hl,
      ay = o.y - sa * hl,
      bx = o.x + ca * hl,
      by = o.y + sa * hl,
      L2 = (bx - ax) ** 2 + (by - ay) ** 2;
    return cells.some(([cx, cy]) => {
      const px = (cx + 0.5) * CELL,
        py = (cy + 0.5) * CELL,
        u = L2 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L2)) : 0;
      return Math.hypot(px - (ax + u * (bx - ax)), py - (ay + u * (by - ay))) <= CELL * 0.75;
    });
  }
  const hw = (d.w * o.scale * CELL * (o.len || 1)) / 2,
    hh = (d.h * o.scale * CELL) / 2,
    ex = hw * Math.abs(ca) + hh * Math.abs(sa),
    ey = hw * Math.abs(sa) + hh * Math.abs(ca);
  return cells.some(
    ([cx, cy]) =>
      Math.abs((cx + 0.5) * CELL - o.x) <= ex + CELL * 0.8 && Math.abs((cy + 0.5) * CELL - o.y) <= ey + CELL * 0.8,
  );
}
export const rsMsg = (p, m) => rsTo(p, { t: 'msg', m });
export const RS_SH = new Set(SHAPES.map((s) => s[0]));
export function rsAct(p, d) {
  const t = tokById(p.tok);
  if (!t) return;
  const L = t.lv,
    now = Date.now();
  if (d.t === 'use') {
    const inv = rsInv(L),
      i = inv && inv.get(+d.i);
    if (i === undefined) return;
    const go = rsWith(L, () => rsUse(p, t, i, { x: +d.x || 0, y: +d.y || 0 }), L !== mapScene.cur);
    if (go && go.tg !== undefined) rsTravel(p, t, L, go);
    else if (L !== mapScene.cur) tokChanged();
    return;
  }
  if (d.t === 'ping') {
    if (now - (p.pingAt || 0) < 450 || !isFinite(d.x) || !isFinite(d.y)) return;
    p.pingAt = now;
    const x = Math.max(0, Math.min(mapScene.cols * CELL, +d.x)),
      y = Math.max(0, Math.min(mapScene.rows * CELL, +d.y));
    const c = themeHex(t && t.lk && t.lk.th); // In the player's theme colour
    const m = { t: 'ping', x, y, ...(c ? { c } : {}) };
    if (L === mapScene.cur) {
      addPing(x, y, c);
      pingSfx();
      tvSend(m);
    } else rsToLv(L, m);
    return;
  }
  if (d.t === 'ruler') {
    let pts = null;
    if (Array.isArray(d.pts) && d.pts.length >= 2 && d.pts.length <= 40)
      pts = d.pts
        .slice(0, 40)
        .map((q) => [
          Math.max(0, Math.min(mapScene.cols * CELL, +q[0] || 0)),
          Math.max(0, Math.min(mapScene.rows * CELL, +q[1] || 0)),
        ]);
    const c = themeHex(t && t.lk && t.lk.th); // In the player's theme colour
    if (pts) PRUL.set(t.id, { pts, lv: L, ...(c ? { c } : {}) });
    else PRUL.delete(t.id);
    const m = { t: 'prul', k: t.id, pts, lv: L, ...(c ? { c } : {}) };
    if (L === mapScene.cur) tvSend(m);
    else rsToLv(L, m);
    draw();
    return;
  }
  if (d.t === 'spell') {
    rsSpell(p, t, d.T);
    return;
  }
  if (d.t === 'spellDel') {
    const T = V.tpls.find((q) => q.id === d.id);
    if (!T || T.own !== t.id) return;
    V.tpls = V.tpls.filter((q) => q !== T);
    removeScar(T.id);
    tokChanged();
    if (!$('tplPanel').hidden) renderTplPanel();
    return;
  }
  if (d.t === 'init') {
    cbInit(t.id, d.v);
    return;
  }
  if (d.t === 'endturn') {
    cbNext(t.id);
    return;
  }
}
// a door, window, tent curtain, chest or stairs clicked by a player. Runs with the player's level swapped in.
export function rsUse(p, t, i, pt) {
  const o = mapScene.objects[i];
  if (!o) return null;
  const D = STAMPS[o.type] || {};
  const door = CLICK.has(o.type) && o.type !== 'caveentry',
    shelter = !!D.shelter,
    chest = CHESTS.has(o.type),
    link = isLink(o);
  if (!door && !shelter && !chest && !link) return null;
  if (secretHid(i)) return null; // secrets are found by the DM, not by clicking
  if (door && !doorShown(i)) return null;
  if ((chest || link || shelter) && V.dark) {
    const r = regionAt(o.x, o.y);
    if (r >= 0 && !(V.vis && V.vis[r]) && !shelter) return null;
  }
  if (!rsReach(t, o, door)) {
    rsMsg(p, 'You\u2019re not close enough to ' + (link ? 'use that.' : 'open that.'));
    return null;
  }
  if (link) {
    const tg = linkTarget(o, pt);
    if (tg === undefined) return null;
    const P = lvPartner(o, tg);
    return { tg, up: tg > mapScene.cur, P, type: o.type };
  }
  const here = RS_CUR === null;
  if (door || shelter) {
    if (here) {
      toggleDoor(i);
      return null;
    }
    if (V.open.has(i)) V.open.delete(i);
    else V.open.add(i);
    computeVisible();
    return null;
  }
  if (chest) {
    if (here) {
      toggleChest(i);
      return null;
    }
    if (V.open.has(i)) V.open.delete(i);
    else V.open.add(i);
    return null;
  }
  return null;
}
// only that player's token goes; the room they arrive in lights up on that level
export function rsTravel(p, t, from, go) {
  const tg = go.tg,
    here = tg === mapScene.cur;
  rsWith(
    tg,
    () => {
      const sp = freeSpots(go.P.x, go.P.y, 1, new Set([t]))[0],
        [x, y] = snapTok(sp[0], sp[1], t.sz);
      t.lv = tg;
      t.x = x;
      t.y = y;
      const r = regionAt(go.P.x, go.P.y);
      if (r >= 0) V.manual.add(r);
      if (go.P.hid) {
        const fi = mapScene.objects.indexOf(go.P);
        if (fi >= 0) V.found.add(fi);
      }
      computeVisible();
    },
    !here,
    go.P,
  );
  if (here) refreshState(true);
  else tokChanged();
  rsSyncUI();
}
// a spell area from a player: cones, lines and emanations start at their token; the rest anywhere they can see
export function rsSpell(p, t, T) {
  if (!T || typeof T !== 'object' || !RS_SH.has(T.sh)) return;
  const ft = Math.round(+T.ft / 5) * 5;
  if (!(ft >= 5 && ft <= 300)) return;
  const w = Math.max(5, Math.min(60, Math.round((+T.w || 5) / 5) * 5)),
    dmg = typeof T.dmg === 'string' && DMGC[T.dmg] ? T.dmg : 'other',
    fx = typeof T.fx === 'string' && FX[T.fx] ? T.fx : null,
    nm = String(T.nm || '').slice(0, 40);
  let x = +T.x,
    y = +T.y;
  const ang = isFinite(+T.ang) ? +T.ang : 0;
  const atTok = T.sh === 'cone' || (T.sh === 'line' && !T.free) || T.sh === 'emanation' || (T.sh === 'cube' && !!T.o); // Self cube
  // from a movable effect of their own on this level (the dragon a player's Illusory Dragon made), not from their token
  // or from the creature they gave a breath to (Dragon's Breath), or their companion
  const at = atTok && T.sh !== 'emanation' && T.at ? V.tpls.find((q) => q.id === T.at && q.own === t.id && q.lv === t.lv && q.pm !== undefined) || V.tokens.find((q) => q.id === T.at && q.lv === t.lv && (Object.values(t.agn || {}).some((a) => a.to === T.at) || String(q.pal || '').startsWith(t.id + '|'))) || null : null;
  if (atTok) {
    x = (at || t).x;
    y = (at || t).y;
  } else {
    if (!isFinite(x) || !isFinite(y)) return;
    x = Math.max(0, Math.min(mapScene.cols * CELL, x));
    y = Math.max(0, Math.min(mapScene.rows * CELL, y));
    const ok = rsWith(t.lv, () => {
      for (const [dx, dy] of [
        [0, 0],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const X = x + dx * 2,
          Y = y + dy * 2;
        if (!isSolidCell(Math.floor(X / CELL), Math.floor(Y / CELL)) && cellVisible(X, Y)) return true;
      }
      return false;
    });
    if (!ok) {
      rsMsg(p, 'You can\u2019t see that spot.');
      return;
    }
  }
  const N = {
    id: tokId(),
    lv: t.lv,
    sh: T.sh,
    x,
    y,
    ang: T.sh === 'emanation' ? 0 : ang,
    ft,
    w,
    dmg,
    nm,
    by: p.name,
    own: t.id,
  };
  if (fx) N.fx = fx;
  if (T.sh === 'emanation') N.tok = t.id;
  else if (atTok) N.o = at ? 1 : Math.max(1, Math.min(4, t.sz || 1)); // starts at the edge of the caster's space
  if (t.lv === mapScene.cur) {
    fxSound(N);
    fxFire(N);
  }
  V.tpls.push(N);
  addScar(N);
  tokChanged();
  if (!$('tplPanel').hidden) renderTplPanel();
}
// Sounds for remote screens: the animals' calls happen in the DM window, so they're passed on (players play them themselves)
export const RS_WLS = {};
export function rsWls(k, c, n) {
  if (scr.ROLE === 'dm' && k && c && rsOn()) {
    const now = performance.now();
    if (now - (RS_WLS[k] || 0) < 900) return;
    RS_WLS[k] = now;
    rsToLv(mapScene.cur, { t: 'wls', k, x: c.x, y: c.y, n });
  }
}
// was a wrapper round wlSnd (no monkey-patching): wlSnd calls it through net-link.js
linkRemote({ rs: RS, rsOn, rsFwd, rsSyncUI, rsRosterAll, rsWls });

// "Joining: The Lost Mine": the hosted campaign's name and icon (its description may hold secrets: never sent)
export function rsCamp() {
  try {
    const c = campaignId() && JSON.parse(prefs.getItem('campaign-nm') || 'null');
    return c && c.nm ? { camp: { nm: String(c.nm).slice(0, 60), ic: String(c.ic || '').slice(0, 24) } } : {};
  } catch {
    return {};
  }
}
