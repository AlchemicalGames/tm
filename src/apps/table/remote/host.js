// Remote screens on the DM table: the host side. Players join from play.html; the DM table is the only authority.
//
// Moved from the frozen v63 viewer by a script (tm1/port/tm0.5-port-tool.txt): the code is v63's own, reformatted, with the
// hand patches listed there (one message schema, snapshot then patches, playerView(), the TM1 map model). See tm1/tm0.5-notes.md.
import { prefs } from '../prefs.js';
import { game } from '../game-link.js';
import { rsAct, rsCamp, rsLvState, rsRosterAll, rsSyncUI } from './host-2.js';
const LET_IN = new WeakSet(), letIn = (d) => (LET_IN.add(d), d); // TM1.20.0: joins the DM let in
import { currentMap } from '../session.js';
import {
  CLICK,
  PICS,
  SDOOR,
  TV,
  V,
  blocksSight,
  cellVisible,
  draw,
  freeSpots,
  goreMove,
  iconOf,
  liveSend,
  mpSend,
  pbFind,
  pbFor,
  picKey,
  picSet,
  rsPic,
  snapTok,
  toast,
  tokBl,
  tokById,
  tokChanged,
  tokId,
  tokPlayers,
  tplOrigin,
  tvSend,
  tvSnap,
  viewRect,
  vs,
} from '../v63/index.js';
import { seedFromText } from '../../../core/random.js';
import { ask, emit } from '../../../plugins/host.js';
import { firstFree, isDicePattern, isPlayerColour } from '../../../rules/players.js';
import { APP_VERSION } from '../../../core/version.js';
import { levelCells } from '../../../engine/level-scene.js';
import { isSolidCell, isTrap, mapScene } from '../../../engine/scene/index.js';
import { saveMap, withoutTm1Additions } from '../../../model/map.js';
import { createSender } from '../../../net/patch.js';
import { hostId, loadPeer, newCode, peerOptions, wrapConnection } from '../../../net/peer.js';
import { playerObjects, playerView } from '../../../net/player-view.js';
import { PROTOCOL, validate } from '../../../net/schema.js';
import { CELL, SOLID, STAMPS } from '../../../stamps/art/index.js';

export const RS_KEY = 'remote';
export const RS = {
  on: false,
  code: '',
  peer: null,
  pl: new Map(),
  fm: null,
  away: new Set(),
  stat: '',
  retry: 0,
  rt: 0,
  sentId: '',
  liveAt: 0,
  liveT: 0,
  liveM: null,
  lob: new Set(),
};
export const rsOn = () => !!(RS && RS.on && [...RS.pl.values()].some((p) => p.on));
export const rsCodeNew = newCode;
export const rsLink = () => new URL('play.html#join=' + RS.code, location.href).href;
export function rsLoad() {
  try {
    return JSON.parse(prefs.getItem(RS_KEY) || 'null') || {};
  } catch (e) {
    return {};
  }
}
export function rsSave() {
  try {
    const toks = {};
    for (const [pid, p] of RS.pl) if (p.tok) toks[pid] = { tok: p.tok, name: p.name, who: p.who || '' };
    prefs.setItem(RS_KEY, JSON.stringify(RS.on ? { on: true, code: RS.code, toks } : { on: false }));
  } catch (e) {}
}
/* ----- DM side ----- */
export async function rsStart(fresh) {
  if (!(await loadPeer())) {
    toast('Remote screens couldn\u2019t start: the connection library didn\u2019t load.');
    RS.on = false;
    rsSyncUI();
    return;
  }
  const sv = rsLoad();
  RS.code = !fresh && sv.on && sv.code ? sv.code : rsCodeNew();
  RS.on = true;
  RS.pl = new Map();
  RS.away = new Set();
  RS.sentId = '';
  if (!fresh && sv.code === RS.code && sv.toks && typeof sv.toks === 'object')
    for (const pid in sv.toks) {
      const o = sv.toks[pid];
      if (o && typeof o.tok === 'string')
        RS.pl.set(pid, {
          pid,
          name: String(o.name || 'Player').slice(0, 24),
          who: String(o.who || '').slice(0, 24),
          tok: o.tok,
          conn: null,
          on: false,
          last: 0,
          pic: null,
          mapSig: '',
          tx: createSender(),
        });
    }
  for (const p of RS.pl.values()) RS.away.add(p.tok);
  rsSave();
  rsPeer();
  rsSyncUI();
  draw();
}
export function rsPeer() {
  if (!RS.on) return;
  try {
    if (RS.peer) RS.peer.destroy();
  } catch (e) {}
  RS.stat = 'Starting\u2026';
  rsSyncUI();
  let P;
  try {
    P = new globalThis.peerjs.Peer(hostId(RS.code), peerOptions());
  } catch (e) {
    RS.stat = 'Couldn\u2019t start remote screens here.';
    rsSyncUI();
    return;
  }
  RS.peer = P;
  P.on('open', () => {
    if (RS.peer !== P) return;
    RS.retry = 0;
    RS.stat = '';
    rsSyncUI();
  });
  P.on('connection', (c) => {
    if (RS.peer !== P || !RS.on) {
      try {
        c.close();
      } catch (e) {}
      return;
    }
    rsConn(c);
  });
  P.on('disconnected', () => {
    if (RS.peer !== P || !RS.on) return;
    RS.stat = 'Reconnecting\u2026';
    rsSyncUI();
    setTimeout(() => {
      if (RS.peer === P && RS.on && P.disconnected && !P.destroyed)
        try {
          P.reconnect();
        } catch (e) {}
    }, 3000);
  });
  P.on('error', (e) => {
    if (RS.peer !== P || !RS.on) return;
    const ty = e && e.type;
    if (ty === 'peer-unavailable') return;
    RS.stat =
      ty === 'unavailable-id'
        ? 'This link is busy (another window may be hosting it). Trying again\u2026 Close the other viewer, or press New link.'
        : 'Can\u2019t reach the connection server. Trying again\u2026';
    rsSyncUI();
    clearTimeout(RS.rt);
    RS.rt = setTimeout(
      () => {
        if (RS.peer === P && RS.on) rsPeer();
      },
      Math.min(30000, 2000 * 2 ** Math.min(RS.retry++, 4)),
    );
  });
}
export function rsStop(why) {
  for (const p of RS.pl.values())
    if (p.conn) {
      rsTo(p, { t: 'end', why: why || 'ended' });
      const c = p.conn;
      setTimeout(() => {
        try {
          c.close();
        } catch (e) {}
      }, 400);
    }
  RS.on = false;
  const P = RS.peer;
  RS.peer = null;
  clearTimeout(RS.rt);
  setTimeout(() => {
    try {
      P && P.destroy();
    } catch (e) {}
  }, 500);
  RS.pl = new Map();
  RS.away = new Set();
  RS.fm = null;
  RS.stat = '';
  rsSave();
  rsSyncUI();
  draw();
}
export function rsTo(p, m) {
  if (!validate('down', m)) {
    console.error('Remote screens: message not in the schema', m && m.t);
    return;
  }
  const c = p.conn;
  if (c && c.open)
    try {
      c.send(m);
    } catch (e) {}
}
export function rsPush(p, st) {
  if (!st) return;
  if (!p.tx) p.tx = createSender();
  const m = p.tx.next(st);
  if (m) rsTo(p, m);
}
export function rsAll(m) {
  for (const p of RS.pl.values()) if (p.on) rsTo(p, m);
}
export function rsConn(c) {
  const ctx = { c, pl: null, n: 0, t0: 0 };
  wrapConnection(c, 'up', (d) => rsData(ctx, d), { limit: 20 }); // at most 20 requests a second per player; only messages the schema knows
  c.on('close', () => {
    RS.lob.delete(ctx);
    rsGone(ctx);
  });
  c.on('error', () => {
    RS.lob.delete(ctx);
    rsGone(ctx);
  });
  const chk = () => {
    if (ctx.pl) return;
    if (ctx.lob && Date.now() - ctx.lob < 600000) {
      setTimeout(chk, 20000);
      return;
    }
    RS.lob.delete(ctx);
    try {
      c.close();
    } catch (e) {}
  };
  setTimeout(chk, 20000);
}
// must say who it is within 20 s (10 min while picking a character)
export function rsGone(ctx) {
  const p = ctx.pl;
  if (!p || p.conn !== ctx.c) return;
  p.conn = null;
  p.on = false;
  if (p.tok) RS.away.add(p.tok);
  toast(p.name + ' disconnected');
  rsSyncUI();
  draw();
}
export function rsData(ctx, d) {
  const p = ctx.pl;
  if (d.t === 'join') {
    if (!p) {
      RS.lob.delete(ctx);
      rsJoin(ctx, d);
    }
    return;
  }
  if (d.t === 'roster') {
    if (!p) rsRoster(ctx, d);
    return;
  }
  if (!p || p.conn !== ctx.c) return;
  p.last = Date.now();
  if (RS.away.has(p.tok)) {
    RS.away.delete(p.tok);
    rsSyncUI();
    draw();
  }
  if (d.t === 'hb') return;
  if (d.t === 'need') {
    rsWelcome(p);
    return;
  }
  if (d.cid && !game.first(p.pid + ':' + d.cid)) return; // delivered twice
  // TM0.8: rolls go to the play plug-in (it also notes doors and spells for the game clock and the log)
  if (ask('remoteUp', p, d)) return;
  if (d.t === 'move' || d.t === 'drag') {
    const t = tokById(p.tok);
    if (!t || d.id !== t.id || !V.loaded || !isFinite(d.x) || !isFinite(d.y)) return; // only their own token
    const x = Math.max(0, Math.min(mapScene.cols * CELL, +d.x)),
      y = Math.max(0, Math.min(mapScene.rows * CELL, +d.y));
    if (d.t === 'drag') {
      if (vs.ptr && vs.ptr.mode === 'tok') return;
      const to = snapTok(x, y, t.sz),
        from = [t.x, t.y];
      vs.DRAG = { id: t.id, from, to, path: pbFor(t, from, to) };
      liveSend();
      draw();
      return;
    }
    if (vs.DRAG && vs.DRAG.id === t.id) {
      vs.DRAG = null;
      liveSend();
    }
    const f0 = [t.x, t.y],
      [sx, sy] = snapTok(x, y, t.sz);
    t.x = sx;
    t.y = sy;
    {
      let pp = null;
      if (t.lv === mapScene.cur)
        try {
          const r = pbFind(t, f0, [sx, sy]);
          pp = r && r.pts;
        } catch (e) {}
      goreMove(t, pp || [f0, [sx, sy]]);
    }
    tokChanged();
    return;
  }
  if (!V.loaded) return;
  try {
    rsAct(p, d);
  } catch (e) {
    console.error(e);
  }
}
export async function rsJoin(ctx, d) {
  const pid = String(d.pid || '');
  if (!/^[a-z0-9]{12,40}$/.test(pid)) {
    try {
      ctx.c.close();
    } catch (e) {}
    return;
  }
  if (String(d.ver) !== APP_VERSION) {
    try { ctx.c.send({ t: 'end', why: 'version' }); } catch (e) {}
    setTimeout(() => { try { ctx.c.close(); } catch (e) {} }, 400);
    return;
  }
  ctx.pl = { pending: 1 }; // ignore anything else until the join is done
  const name =
    String(d.name || '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 24) || 'Player';
  const pic = await rsPic(d.pic);
  if (!RS.on || !ctx.c.open) {
    ctx.pl = null;
    return;
  }
  const sub = typeof d.claim === 'string' ? (rsRosterList().find((q) => q.id === d.claim) || {}).nm || '' : ''; // TM1.20.0 (A): ask before letting them in
  if (!LET_IN.has(d) && !(await (await import('./host-gate.js')).gate(ctx, d, { code: RS.code, known: RS.pl.has(pid), name, sub, go: () => rsJoin(ctx, letIn(d)), onChange: rsSyncUI }))) return; // not a field a player could send
  let p = RS.pl.get(pid);
  let back = !!p;
  if (p) {
    if (p.conn && p.conn !== ctx.c) {
      const o = p.conn;
      p.conn = null;
      try {
        o.close();
      } catch (e) {}
    }
    if (!p.tok || !V.loaded || !tokById(p.tok)) p.name = name; // TM1.0.6: their character's name stays
  } else {
    p = { pid, name, tok: null, conn: null, on: false, last: 0, pic: null, mapSig: '', tx: createSender() };
    RS.pl.set(pid, p);
    // TM1.0.6 (N11): the same name from another browser or device takes back the token (and character) they had
    const nm = name.toLowerCase();
    const old = typeof d.claim === 'string' ? null : [...RS.pl.values()].find((q) => q !== p && (!q.on || RS.away.has(q.tok)) && q.tok && (!V.loaded || tokById(q.tok)) && [q.who, q.name].some((s) => String(s || '').toLowerCase() === nm));
    if (old) {
      const oc = old.conn; // a screen that went quiet (a phone asleep) is replaced by this one
      old.conn = null;
      if (oc) setTimeout(() => { try { oc.close(); } catch (e) {} }, 0);
      p.tok = old.tok;
      p.name = old.name;
      if (old.pc) p.pc = old.pc;
      if (old.pd) p.pd = old.pd;
      RS.pl.delete(old.pid);
      back = true;
    }
  }
  p.who = name;
  p.conn = ctx.c;
  p.on = true;
  p.last = Date.now();
  p.pic = pic;
  if (isPlayerColour(d.col)) p.pc = d.col; // TM0.8: the colour they picked (rsEnsure settles clashes)
  if (isDicePattern(d.pat)) p.pd = d.pat; // TM0.8.2: and their dice pattern
  p.mapSig = '';
  ctx.pl = p;
  const ct = !back && typeof d.claim === 'string' && V.loaded ? tokById(d.claim) : null; // v62: a character picked from the saved game
  if (ct && ct.k === 'p' && !rsOwned(ct.id, p)) {
    for (const q of RS.pl.values())
      if (q !== p && q.tok === ct.id) {
        q.tok = null;
        RS.away.delete(ct.id);
      }
    p.tok = ct.id;
    p.name = ct.nm || name;
    p.pic = PICS.get(ct.id) || pic;
  } else if (!back && typeof d.claim === 'string' && V.loaded) ask('remoteClaim', p, d.claim); // TM0.9: a saved character (dnd plug-in)
  rsWelcome(p);
  if (p.tok) RS.away.delete(p.tok);
  rsSave();
  toast(p.name + (back ? ' is back' : ct && p.tok === ct.id ? ' joined (character from the saved game)' : ' joined'));
  rsSyncUI();
  rsRosterAll();
  draw();
}
// their party token: kept if it's still on the map (reconnects, reloads), otherwise a new one next to the party / at the Party start
export function rsEnsure(p) {
  if (!V.loaded) return null;
  let t = p.tok && tokById(p.tok);
  if (!t) {
    const nm = String(p.name || '').toLowerCase(),
      same = V.tokens.find((q) => q.k === 'p' && String(q.nm || '').toLowerCase() === nm && !rsOwned(q.id, p));
    if (same) {
      t = same;
      p.tok = t.id;
      rsSave();
    }
  }
  if (!t) {
    const at = rsSpot(),
      [x, y] = snapTok(at[0], at[1], 1);
    t = { id: tokId(), k: 'p', nm: p.name, sz: 1, col: null, cond: [], hide: false, lv: mapScene.cur, x, y };
    V.tokens.push(t);
    p.tok = t.id;
    rsSave();
    tokChanged();
  } else if (t.nm !== p.name) {
    t.nm = p.name;
    tokChanged();
  }
  rsColour(p, t);
  emit('remoteToken', p, t); // TM0.9: the player's saved character goes with their token (dnd plug-in)
  if (p.pic) {
    if (PICS.get(t.id) !== p.pic) {
      picSet(t.id, p.pic);
      if (!t.pic) {
        t.pic = 1;
        tokChanged();
      }
      tvSend({ t: 'pic', id: t.id, d: p.pic });
    }
  }
  return t;
}
// TM0.8: no two connected players share a colour. A saved character keeps its own (t.pc); a new one gets the colour the
// player picked, or the first free one.
export function rsTaken(skip) {
  const out = [];
  for (const q of RS.pl.values()) {
    if (q === skip || !q.on || !q.tok) continue;
    const t = tokById(q.tok);
    if (t && t.pc) out.push(t.pc);
  }
  return out;
}
export function rsColour(p, t) {
  const taken = rsTaken(p);
  let c = t.pc && !taken.includes(t.pc) ? t.pc : null;
  if (!c && p.pc && !taken.includes(p.pc)) c = p.pc;
  if (!c) c = firstFree(taken) || t.pc || p.pc || null;
  p.pc = c;
  let ch = false;
  if (c && t.pc !== c) {
    t.pc = c;
    ch = true;
  }
  if (p.pd && !t.pd) {
    t.pd = p.pd; // a saved character keeps its own pattern
    ch = true;
  }
  if (ch) tokChanged();
}
export function rsSpot() {
  const P = V.tokens.filter((t) => t.k === 'p' && t.lv === mapScene.cur);
  let c;
  if (P.length) c = [P.reduce((a, t) => a + t.x, 0) / P.length, P.reduce((a, t) => a + t.y, 0) / P.length];
  else {
    const st = mapScene.objects.find((o) => o.type === 'partystart');
    if (st) c = [st.x, st.y];
    else {
      const r = viewRect();
      c = [r.x + r.w / 2, r.y + r.h / 2];
    }
  }
  return freeSpots(c[0], c[1], 1)[0];
}
export function rsWelcome(p) {
  if (!p.conn) return;
  if (!V.loaded) {
    rsTo(p, { t: 'welcome', ver: APP_VERSION, proto: PROTOCOL, tok: p.tok, name: p.name });
    rsTo(p, { t: 'nomap' });
    return;
  }
  const t = rsEnsure(p);
  rsTo(p, { t: 'welcome', ver: APP_VERSION, proto: PROTOCOL, tok: t.id, name: p.name });
  for (const q of V.tokens) if (q.pic && PICS.has(q.id)) rsTo(p, { t: 'pic', id: q.id, d: PICS.get(q.id) });
  const F = rsMap();
  p.mapSig = F.sig;
  rsTo(p, { t: 'map', id: TV.mapId, raw: F.text, hash: F.hash, name: V.name, lvl: mapScene.cur });
  p.tx = createSender();
  rsPush(p, rsLvState(rsLvOf(p), tvSnap()));
  rsTo(p, { t: 'goto', r: TV.view || viewRect(), lv: mapScene.cur });
  mpSend((m) => rsTo(p, m));
  emit('remoteWelcome', (m) => rsTo(p, m), p); // TM0.8: the game log so far (play plug-in)
}
// v63's later wrapper folded in: the DM's own monster pictures
export function rsMapsOut() {
  const F = rsMap();
  for (const p of RS.pl.values())
    if (p.on && p.mapSig !== F.sig) {
      p.mapSig = F.sig;
      rsTo(p, { t: 'map', id: TV.mapId, raw: F.text, hash: F.hash, name: V.name, lvl: mapScene.cur });
    }
  return F;
}
// every message for the TV also goes to the remote players, filtered
export function rsFwd(m) {
  if (m.tvOnly || !rsOn()) return;
  switch (m.t) {
    case 'map':
      if (TV.mapId !== RS.sentId) {
        RS.sentId = TV.mapId;
        RS.fm = null;
        for (const p of RS.pl.values()) if (p.on) rsWelcome(p);
      }
      return;
    case 'state': {
      if (!V.loaded) return;
      for (const p of RS.pl.values()) if (p.on && !tokById(p.tok)) rsEnsure(p);
      rsMapsOut();
      const by = new Map();
      for (const p of RS.pl.values())
        if (p.on) {
          const L = rsLvOf(p);
          if (!by.has(L)) by.set(L, []);
          by.get(L).push(p);
        }
      for (const [L, ps] of by) {
        let st = null;
        try {
          st = rsLvState(L, m.s);
        } catch (e) {
          console.error(e);
        }
        if (st) for (const p of ps) rsPush(p, st);
      }
      return;
    }
    case 'live': {
      clearTimeout(RS.liveT);
      RS.liveM = m;
      const go = () => {
        RS.liveAt = performance.now();
        const L = { ...RS.liveM };
        if (L.drag) {
          const t = tokById(L.drag.id);
          if (!t || !(t.k === 'p' || tokPlayers(t, L.drag.to[0], L.drag.to[1]))) L.drag = null;
        }
        if (L.tpl && !rsTplVis(L.tpl)) L.tpl = null;
        rsToLv(mapScene.cur, L);
      };
      if (performance.now() - RS.liveAt > 75) go();
      else RS.liveT = setTimeout(go, 75);
      return;
    }
    case 'trap': {
      const F = rsMapsOut(),
        ix = F.idx[mapScene.cur];
      if (ix && ix.has(m.i)) rsToLv(mapScene.cur, { ...m, i: ix.get(m.i) });
      return;
    }
    case 'spark':
    case 'ping':
    case 'wl':
      rsToLv(mapScene.cur, m);
      return;
    case 'prul':
      rsToLv(m.lv, m);
      return;
    case 'view': {
      clearTimeout(RS.vwT);
      const go = () => {
        RS.vwAt = performance.now();
        rsAll({ t: 'goto', r: m.r, lv: mapScene.cur });
      };
      if (performance.now() - (RS.vwAt || 0) > 250) go();
      else RS.vwT = setTimeout(go, 250);
      return;
    }
    case 'wind':
    case 'wx':
    case 'wxf':
    case 'nomap':
    case 'pic':
    case 'roll': // TM0.8: rolls shown to the players (secret DM rolls are never sent) and the players' game log
    case 'log':
    case 'reveal': // TM1.0.1: a DM roll he chose to show, verdicts, hits, announcements, animations, dice pictures
    case 'verdict':
    case 'hit':
    case 'ann':
    case 'fx':
    case 'dicepic':
      rsAll(m);
      return;
  }
}
export function rsToLv(L, m) {
  for (const p of RS.pl.values()) if (p.on && rsLvOf(p) === L) rsTo(p, m);
}
export function rsLvOf(p) {
  const t = p.tok && tokById(p.tok);
  return t ? t.lv : mapScene.cur;
}
// the players' copy of the map (all levels). Cached until something hidden is found, sprung or re-armed.
export function rsMap() {
  const lvF = (n) => {
    if (n === mapScene.cur) return { found: V.found, sprung: V.sprung, seeds: V.seed };
    const L = (V.lvs || {})[n] || {};
    return { found: new Set(L.found || []), sprung: new Set(L.sprung || []), seeds: new Map(L.seeds || []) };
  };
  const M = currentMap(),
    ks = [...M.levels.keys()].sort((a, b) => a - b);
  const sig =
    TV.mapId +
    '|' +
    ks
      .map((n) => {
        const q = lvF(n);
        return n + ':' + [...q.found].sort() + '/' + [...q.sprung].sort() + '/' + [...q.seeds.keys()].sort();
      })
      .join(';');
  if (RS.fm && RS.fm.sig === sig) return RS.fm;
  const levels = new Map(),
    idx = {};
  for (const n of ks) {
    const d = M.levels.get(n),
      c = n === mapScene.cur ? { terrain: mapScene.terrain } : levelCells(M, n);
    const r = playerObjects(d.objects, lvF(n), {
      isTrap,
      isSecretDoor: (o) => SDOOR.has(o.type),
      disguise: (o, objs) => rsDisg(o, { objects: objs, terrain: c.terrain, bg: d.bg }),
    });
    idx[n] = r.index;
    levels.set(n, { ...d, objects: r.objects });
  }
  const text = withoutTm1Additions(saveMap({ meta: { ...M.meta, editorLevel: mapScene.cur }, levels }));
  RS.fm = { sig, idx, text, hash: seedFromText(text).toString(36) };
  return RS.fm;
}
// an unfound secret door is sent as the wall it sits in (same picture the TV shows)
export function rsDisg(o, d) {
  const dd = STAMPS[o.type],
    len = (dd.w || 1) * (o.len || 1) * o.scale,
    a = (o.rot * Math.PI) / 180,
    hx = (Math.cos(a) * len * CELL) / 2,
    hy = (Math.sin(a) * len * CELL) / 2,
    E = [
      [o.x - hx, o.y - hy],
      [o.x + hx, o.y + hy],
    ];
  let best = null,
    bd = CELL * 0.35;
  for (const w of d.objects) {
    if (w === o || !blocksSight(w.type) || CLICK.has(w.type)) continue;
    const wd = STAMPS[w.type],
      wl = (wd.w || 1) * (w.len || 1) * w.scale,
      wa = (w.rot * Math.PI) / 180,
      wx = (Math.cos(wa) * wl * CELL) / 2,
      wy = (Math.sin(wa) * wl * CELL) / 2;
    for (const [px, py] of [
      [w.x - wx, w.y - wy],
      [w.x + wx, w.y + wy],
    ])
      for (const [ex, ey] of E) {
        const dq = Math.hypot(px - ex, py - ey);
        if (dq < bd) {
          bd = dq;
          best = w;
        }
      }
  }
  let type = 'wall',
    v = 0;
  if (best) {
    type = best.type;
    v = best.v || 0;
  } else {
    const t = String(d.terrain[Math.floor(o.x / CELL) + ',' + Math.floor(o.y / CELL)] || d.bg);
    if ((d.bg === SOLID || /cave|rock/.test(t)) && STAMPS.cavewall) type = 'cavewall';
  }
  return { type, x: o.x, y: o.y, rot: o.rot, scale: 1, flip: false, v, ...(len !== 1 ? { len } : {}) };
}
export function rsTplVis(T) {
  const O = tplOrigin(T);
  if (!O) return false;
  if (O.t) return tokPlayers(O.t, O.x, O.y);
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const x = O.x + dx * 2,
      y = O.y + dy * 2;
    if (!isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL)) && cellVisible(x, y)) return true;
  }
  return false;
}
export function rsState(S) {
  const ix = (RS.fm && RS.fm.idx[mapScene.cur]) || new Map(),
    toks = new Set(),
    tpls = new Set(),
    bl = new Set(),
    looks = new Map();
  for (const t of S.tokens || []) {
    if (t.k === 'p') continue;
    if (tokPlayers(t)) toks.add(t.id);
    if (t.hpMax > 0 || t.hp !== undefined) if (tokBl(t)) bl.add(t.id);
    const ic = iconOf(t),
      k = picKey(t);
    if (ic || k) looks.set(t.id, { ic: ic || null, mk: k ? k.slice(3) : null });
  }
  for (const t of S.tokens || []) if (t.k === 'p' && (t.hpMax > 0 || t.hp !== undefined) && tokBl(t)) bl.add(t.id);
  for (const T of S.tpls || []) if (T.lv === mapScene.cur && rsTplVis(T)) tpls.add(T.id);
  const G = S.gore || V.gore || {},
    gore = {
      s: (G.s || []).filter((q) => q[0] === mapScene.cur && cellVisible((q[1] + 0.5) * CELL, (q[2] + 0.5) * CELL)),
      // TM1.0: players always see footprints, even in undiscovered areas (a trail into the dark is a clue)
      f: (G.f || []).filter((q) => q[0] === mapScene.cur && (q.length >= 10 || cellVisible(q[1], q[2]))),
      g: (G.g || []).filter((q) => q[0] === mapScene.cur && cellVisible((q[1] + 0.5) * CELL, (q[2] + 0.5) * CELL)),
    };
  return playerView(S, { index: ix, level: mapScene.cur, tokensSeen: toks, tplsSeen: tpls, bloodied: bl, looks, gore });
}
// v63's monster/blood wrapper folded in
export function rsRemove(p) {
  rsTo(p, { t: 'end', why: 'removed' });
  const c = p.conn;
  setTimeout(() => {
    try {
      c && c.close();
    } catch (e) {}
  }, 400);
  RS.pl.delete(p.pid);
  RS.away.delete(p.tok);
  V.tokens = V.tokens.filter((t) => t.id !== p.tok);
  PICS.delete(p.tok);
  rsSave();
  tokChanged();
  rsSyncUI();
  rsRosterAll();
  toast(p.name + ' removed from the table.');
}
// v62: the characters a joining player can pick: party tokens on the map that no connected player is playing
export function rsOwned(id, skip) {
  for (const q of RS.pl.values()) if (q !== skip && q.on && q.tok === id) return true;
  return false;
}
export function rsRosterList() {
  if (!V.loaded) return [];
  return V.tokens
    .filter((t) => t.k === 'p' && !rsOwned(t.id))
    .map((t) => ({ id: t.id, nm: String(t.nm || '').slice(0, 32), col: t.col || null, pic: PICS.get(t.id) || null }))
    .concat(ask('rosterMore') || []) // TM0.9: saved characters not on this map yet (dnd plug-in)
    .slice(0, 40);
}
export function rsRoster(ctx, d) {
  if (d && d.ver !== undefined && String(d.ver) !== APP_VERSION) {
    try {
      ctx.c.send({ t: 'end', why: 'version' });
    } catch (e) {}
    return;
  }
  ctx.lob = ctx.lob || Date.now();
  RS.lob.add(ctx);
  const L = rsRosterList(),
    taken = rsTaken(null),
    sig = L.map((q) => q.id + ':' + q.nm + ':' + (q.sub || '') + ':' + (q.pic ? q.pic.length : 0)).join('|') + '#' + taken.join(',');
  if (ctx.rsig === sig && !d) return;
  ctx.rsig = sig;
  try {
    ctx.c.send({ t: 'roster', list: L, taken, ...rsCamp() });
  } catch (e) {}
}
