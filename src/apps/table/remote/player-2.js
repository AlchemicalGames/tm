// Remote screens: a remote player's page (play.html), the TV view plus the player's own toolbar.
//
// Moved from the frozen v63 viewer by a script (tm1/port/tm0.5-port-tool.txt): the code is v63's own, reformatted, with the
// hand patches listed there (one message schema, snapshot then patches, playerView(), the TM1 map model). See tm1/tm0.5-notes.md.
import { ask } from '../../../plugins/host.js';
import './player.js'; // load order: this file's code runs after the one before it, as in v63
import { cancelFrame, nextFrame } from '../../../viewer/frame.js';
import { RP, linkRemote } from '../net-link.js';
import {
  RPS,
  RP_DMV,
  rpChip,
  rpEnd,
  rpRoster,
  rpSeen,
  rpSend,
  rpShowCard,
  rpSndChip,
  rpStat,
  rpStateSfx,
  rpTvSend,
} from './player.js';
import {
  $,
  FX,
  PICS,
  PRUL,
  SHAPES,
  SPELLS,
  TV,
  V,
  cbRender,
  chestAt,
  doorAt,
  draw,
  fxSnap,
  linkAt,
  linkTarget,
  mkEl,
  openMap,
  pbFor,
  picSet,
  pingSfx,
  setZoom,
  showSndPanel,
  snapC,
  snapPan,
  snapTok,
  sparkleSfx,
  toWorldPt,
  toast,
  tplAt,
  tokAt,
  tokById,
  trapSfx,
  tvOnTv,
  view,
  viewChanged,
  viewRect,
  vs,
} from '../v63/index.js';
import { APP_VERSION } from '../../../core/version.js';
import { otherVersion } from '../../../net/patch.js';
import { mapScene, trapKind } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { lookMsg } from './join-look.js';

export function rpRecv(m) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  vs.netRx = (vs.netRx || 0) + 1; // TM1.20.0 (F): the Speed test notes frames an update arrived in
  if ((m.t === 'welcome' && String(m.ver) !== APP_VERSION) || otherVersion(m)) {
    rpEnd('version');
    return;
  }
  switch (m.t) {
    case 'hb':
      return;
    case 'end':
      rpEnd(m.why);
      return;
    case 'wait': // TM1.20.0 (A)
      rpStat('Waiting for the DM to let you in\u2026');
      return;
    case 'roster':
      if (RPS.lobby) rpRoster(m.list, m.taken, m.camp);
      return;
    case 'welcome':
      RPS.joined = true;
      RPS.lobby = false;
      RPS.tok = typeof m.tok === 'string' ? m.tok : null;
      if (!RPS.claim && lookMsg()) rpSend(lookMsg()); // TM1.25.0: their token look and theme colour (join-look.js)
      if (typeof m.name === 'string' && m.name) {
        RPS.name = m.name;
        try {
          const k = 'tm1:rp-' + RP.code,
            o = JSON.parse(sessionStorage.getItem(k) || 'null');
          if (o) {
            o.name = m.name;
            sessionStorage.setItem(k, JSON.stringify(o));
          }
        } catch (e) {}
      }
      rpChip('');
      $('rpMe').textContent = RPS.name;
      if (!V.loaded) rpStat('Waiting for the DM to open the map\u2026');
      return;
    case 'nomap':
      if (!V.loaded) {
        rpShowCard(false);
        rpStat('Waiting for the DM to open the map\u2026');
      }
      return;
    case 'pic':
      if (m.d === null) PICS.delete(m.id);
      else picSet(m.id, m.d);
      cbRender();
      draw();
      return;
    case 'map':
      rpMap(m);
      return;
    case 'msg':
      toast(String(m.m || ''), true);
      return;
    case 'goto':
      if (m.r && isFinite(m.r.w)) {
        RPS.dm = { r: m.r, lv: m.lv };
        if (m.bring && V.loaded) rpGlide(m.r);
      }
      return;
    case 'prul':
      if (m.k === RPS.tok) return; // TM0.9.1: their own ruler comes back from the DM a moment late: it's drawn here already
      if (m.pts) PRUL.set(m.k, { pts: m.pts, lv: m.lv, ...(typeof m.c === 'string' ? { c: m.c } : {}) });
      else PRUL.delete(m.k);
      draw();
      return;
    case 'wls':
      ask('remoteMessage', m); // TM0.6: the wildlife plug-in
      return;
    case 'view':
    case 'center':
    case 'dmhello':
      return;
    case 'live':
      if (RPS.drag || RPS.aim) m = { ...m, drag: RPS.drag || m.drag, tpl: RPS.aim || m.tpl };
      break;
    case 'snap':
    case 'patch': {
      const s = RPS.rx.take(m);
      if (!s) {
        if (Date.now() - RPS.needAt > 2000) {
          RPS.needAt = Date.now();
          rpSend({ t: 'need' });
        }
        return;
      }
      m = { t: 'state', s };
      try {
        rpStateSfx(s);
      } catch (e) {}
      break;
    }
    case 'ping':
      if (V.loaded && rpSeen(m.x, m.y)) pingSfx();
      break;
    case 'spark':
      if (V.loaded && !m.small && rpSeen(m.x, m.y)) sparkleSfx();
      break;
    case 'wxf':
      ask('remoteMessage', m); // TM0.6: the weather plug-in (thunder after the flash)
      break;
  }
  tvOnTv(m);
  if (m.t === 'trap' && V.loaded) {
    const o = mapScene.objects[m.i];
    if (o && rpSeen(o.x, o.y)) trapSfx(trapKind(o).k);
  }
  if (m.t === 'state' && V.loaded) {
    if (!RPS.centered && RPS.tok && tokById(RPS.tok)) rpCentre(true);
    if (RPS.lvMoved) {
      RPS.lvMoved = 0;
      setTimeout(() => {
        const t = RPS.tok && tokById(RPS.tok),
          r = viewRect();
        if (t && t.lv === mapScene.cur && !(t.x > r.x && t.y > r.y && t.x < r.x + r.w && t.y < r.y + r.h))
          rpCentre(false);
      }, 450);
    }
    if (!$('rpSpellP') || !$('rpSpellP').hidden) rpSpellList();
  }
}
export function rpMap(m) {
  if (typeof m.raw !== 'string') return;
  if (m.raw === RPS.raw && V.loaded && TV.mapId === m.id) return;
  const same = V.loaded && TV.mapId === m.id,
    keep = same ? { zoom: vs.zoom, panX: vs.panX, panY: vs.panY } : null; // same map, something revealed: keep the view
  TV.mapId = m.id;
  TV.sig = '';
  TV.openSig = '';
  RPS.raw = m.raw;
  if (!same) RPS.tplSeen = null;
  if (!openMap(m.raw, m.name, { lvl: Number.isInteger(m.lvl) ? m.lvl : 0, tokens: same ? V.tokens : [] })) return;
  $('mapName').hidden = true;
  if (keep) {
    vs.zoom = keep.zoom;
    vs.panX = keep.panX;
    vs.panY = keep.panY;
    viewChanged();
  } else RPS.centered = false;
  $('rpCard').hidden = true;
  $('rpBar').hidden = false;
  if (!RPS.tplSeen) RPS.tplSeen = new Set();
  rpSndChip();
  draw();
}
export function rpCentre(first) {
  const t = RPS.tok && tokById(RPS.tok);
  if (!t) {
    toast('Your character isn\u2019t on the map right now.', true);
    return;
  }
  if (t.lv !== mapScene.cur) {
    toast('Your character is on another level.', true);
    return;
  }
  const cw = view.clientWidth,
    ch = view.clientHeight;
  if (first) vs.zoom = Math.max(0.2, Math.min(2.5, Math.min(cw, ch) / (11 * CELL)));
  vs.panX = cw / 2 - t.x * vs.zoom;
  vs.panY = ch / 2 - t.y * vs.zoom;
  const c = CELL * vs.zoom;
  vs.panX = Math.round(vs.panX / c) * c;
  vs.panY = Math.round(vs.panY / c) * c;
  RPS.centered = true;
  viewChanged();
}
// a short glide to a view rectangle (the DM's view), ending on whole squares
export function rpGlide(r) {
  if (!r || !(r.w > 0) || !(r.h > 0)) return;
  const cw = view.clientWidth,
    ch = view.clientHeight,
    z1 = Math.max(0.03, Math.min(8, Math.min(cw / r.w, ch / r.h)));
  let x1 = cw / 2 - (r.x + r.w / 2) * z1,
    y1 = ch / 2 - (r.y + r.h / 2) * z1;
  const c = CELL * z1;
  x1 = Math.round(x1 / c) * c;
  y1 = Math.round(y1 / c) * c;
  const z0 = vs.zoom,
    x0 = vs.panX,
    y0 = vs.panY,
    t0 = performance.now(),
    D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
  cancelFrame(RPS.gl);
  const step = () => {
    const t = D ? Math.min(1, (performance.now() - t0) / D) : 1,
      k = 1 - (1 - t) ** 3;
    vs.zoom = z0 + (z1 - z0) * k;
    vs.panX = x0 + (x1 - x0) * k;
    vs.panY = y0 + (y1 - y0) * k;
    viewChanged();
    if (t < 1) RPS.gl = nextFrame(step);
  };
  step();
}
export function rpDmvSync() {
  const b = $('rpDmv');
  if (!b) return;
  let far = false;
  if (V.loaded && RPS.dm) {
    const r = RPS.dm.r,
      v = viewRect(),
      d = Math.hypot(r.x + r.w / 2 - (v.x + v.w / 2), r.y + r.h / 2 - (v.y + v.h / 2)) / CELL,
      q = Math.max(r.w, v.w) / Math.max(1, Math.min(r.w, v.w));
    far = d > RP_DMV || q > 1.5;
  }
  if (b.hidden === far) b.hidden = !far;
  const T = $('rpBar');
  if (T) {
    for (const [id, k] of [
      ['rpMove', 'move'],
      ['rpSpellB', 'spell'],
      ['rpRulerB', 'ruler'],
      ['rpPingB', 'ping'],
    ]) {
      const x = $(id);
      if (x) x.classList.toggle('on', RPS.mode === k);
    }
  }
}
export function rpMode(m) {
  RPS.mode = m;
  RPS.aim = null;
  if (vs.LIVE) vs.LIVE = { ...vs.LIVE, tpl: null };
  PRUL.delete('me');
  document.body.classList.toggle('rpAim', m === 'spell' || m === 'ping' || m === 'ruler');
  // TM1.17.0 (H): no Spell panel: the spell comes from the Action bar and its area follows the mouse (Esc or a
  // right-click cancels); a lasting spell goes with a right-click on it → Remove
  rpPop(null);
  rpDmvSync();
  if (m === 'ping') toast('Tap a spot to ping it for everyone.', true);
  else if (m === 'ruler') toast('Drag to measure.', true);
  else if (m === 'spell') toast(matchMedia('(hover: hover)').matches ? 'Click to cast it. Esc or right-click cancels.' : 'Tap the map to place it and drag to aim.', true);
  draw();
}
// small pop-ups above the toolbar: spells, and the Cast / Cancel bar while aiming
export function rpPop(which) {
  for (const id of ['rpSpellP', 'rpCastP']) if ($(id)) $(id).hidden = true;
  if (which === 'spell') rpSpellPanel();
  else if (which === 'cast') rpCastBar();
}
export function rpSpellPanel() {
  let P = $('rpSpellP');
  if (!P) {
    P = mkEl('div', 'rpPop');
    P.id = 'rpSpellP';
    document.body.appendChild(P);
  }
  P.hidden = false;
  P.textContent = '';
  P.append(mkEl('h3', null, 'Spell'));
  const S = RPS.spell,
    r1 = mkEl('div', 'row'),
    sel = mkEl('select');
  sel.setAttribute('aria-label', 'Spell');
  const grp = {};
  SPELLS.forEach((sp, i) => {
    if (sp[5] && FX[sp[5]] && FX[sp[5]].move) return;
    const gn = sp[5] && FX[sp[5]] ? FX[sp[5]].g : 'Damage';
    let og = grp[gn];
    if (!og) {
      og = document.createElement('optgroup');
      og.label = gn;
      grp[gn] = og;
      sel.append(og);
    }
    const o = mkEl('option', null, sp[0] + ' \u00b7 ' + sp[2] + ' ft ' + sp[1]);
    o.value = i;
    if (S.nm === sp[0]) o.selected = true;
    og.append(o);
  });
  const oc = mkEl('option', null, 'Other shape\u2026');
  oc.value = 'custom';
  if (!S.nm) oc.selected = true;
  sel.append(oc);
  sel.onchange = () => {
    const sp = SPELLS[+sel.value];
    if (sel.value === 'custom') {
      RPS.spell = { ...S, nm: '', fx: null };
    } else if (sp) RPS.spell = { nm: sp[0], sh: sp[1], ft: sp[2], w: sp[3], dmg: sp[4], fx: sp[5] || null };
    rpSpellPanel();
  };
  r1.append(sel);
  P.append(r1);
  if (!S.nm) {
    const r2 = mkEl('div', 'row');
    for (const [k, l] of SHAPES) {
      const b = mkEl('button', S.sh === k ? 'primary' : null, l);
      b.onclick = () => {
        RPS.spell = { ...S, sh: k };
        rpSpellPanel();
      };
      r2.append(b);
    }
    P.append(r2);
  }
  const r3 = mkEl('div', 'row'),
    lab = mkEl(
      'label',
      null,
      S.sh === 'sphere' || S.sh === 'cylinder' || S.sh === 'emanation'
        ? 'Radius (ft)'
        : S.sh === 'cube' || S.sh === 'square'
          ? 'Side (ft)'
          : 'Length (ft)',
    ),
    ft = mkEl('input');
  ft.type = 'number';
  ft.min = 5;
  ft.max = 300;
  ft.step = 5;
  ft.value = S.ft;
  ft.onchange = () => {
    const v = Math.round((+ft.value || 5) / 5) * 5;
    RPS.spell = { ...RPS.spell, ft: Math.max(5, Math.min(300, v)) };
  };
  r3.append(lab, ft);
  P.append(r3);
  P.append(
    mkEl(
      'p',
      'hint',
      // TM0.9.1: with a mouse the area follows the pointer; a click casts it, a right-click cancels
      matchMedia('(hover: hover)').matches ? (S.sh === 'emanation' ? 'It spreads out from your token: click the map to cast it.' : 'It follows your mouse' + (S.sh === 'cone' || S.sh === 'line' ? ' from your token' : '') + ': click to cast.') + ' Right-click or Cancel to stop.'
        : S.sh === 'cone' || S.sh === 'line' ? 'It starts at your token: tap the map and drag to aim.' : S.sh === 'emanation' ? 'It spreads out from your token: tap the map to cast it.' : 'Tap where it goes (anywhere you can see), drag to aim, then Cast.',
    ),
  );
  const rc = mkEl('div', 'row'),
    cx = mkEl('button', null, 'Cancel spell');
  cx.id = 'rpSpellCancel';
  cx.onclick = () => rpSpellCancel();
  rc.append(cx);
  P.append(rc);
  const L = mkEl('div');
  L.id = 'rpMine';
  P.append(L);
  rpSpellList();
}
export function rpSpellList() {
  const L = $('rpMine');
  if (!L) return;
  L.textContent = '';
  const mine = V.tpls.filter((T) => T.own === RPS.tok);
  if (!mine.length) return;
  L.append(mkEl('p', 'hint', 'Your spells on the map:'));
  for (const T of mine) {
    const r = mkEl('div', 'mine'),
      x = mkEl('button', null, 'Remove');
    x.onclick = () => rpSend({ t: 'spellDel', id: T.id });
    r.append(mkEl('span', null, (T.nm || T.sh) + ' \u00b7 ' + T.ft + ' ft'), x);
    L.append(r);
  }
}
/** Cast the aimed spell area (TM0.9.1: also straight from a mouse click). */
export function rpCastNow() {
  const T = RPS.aim;
  if (!T) return;
  rpSend({
    t: 'spell',
    T: { sh: T.sh, x: T.x, y: T.y, ang: T.ang, ft: T.ft, w: T.w, dmg: T.dmg, nm: T.nm, fx: T.fx || null },
  });
  RPS.aim = null;
  if (vs.LIVE) vs.LIVE = { ...vs.LIVE, tpl: null };
  rpMode('move');
}
/** TM0.9.1: stop casting (the Cancel spell button, a right-click, Esc); rpMode drops the aimed area. */
export const rpSpellCancel = () => rpMode('move');
const spellAtTok = () => ['cone', 'line', 'emanation'].includes(RPS.spell && RPS.spell.sh) || !!(RPS.spell && RPS.spell.self);
export function rpCastBar() {
  let P = $('rpCastP');
  if (!P) {
    P = mkEl('div', 'rpPop');
    P.id = 'rpCastP';
    document.body.appendChild(P);
  }
  P.hidden = false;
  P.textContent = '';
  const r = mkEl('div', 'row'),
    c = mkEl('button', 'primary', 'Cast'),
    x = mkEl('button', null, 'Cancel');
  c.style.flex = x.style.flex = '1';
  c.onclick = () => rpCastNow();
  x.onclick = () => {
    RPS.aim = null;
    if (vs.LIVE) vs.LIVE = { ...vs.LIVE, tpl: null };
    rpSpellCancel();
    draw();
  };
  r.append(c, x);
  P.append(mkEl('p', 'hint', ((RPS.aim && RPS.aim.nm) || 'Spell') + ': drag to adjust, then Cast.'), r);
}
export function rpAimAt(p, first) {
  const t = RPS.tok && tokById(RPS.tok);
  if (!t || t.lv !== mapScene.cur) {
    toast('Your character isn\u2019t on this level.', true);
    return false;
  }
  const S = RPS.spell;
  const atTok = S.sh === 'cone' || S.sh === 'line' || S.sh === 'emanation' || !!S.self; // TM1.0.2: a self-origin cube (Thunderwave) starts at the caster
  let T = RPS.aim;
  if (first || !T) {
    T = { id: 'aim', lv: mapScene.cur, sh: S.sh, x: t.x, y: t.y, ang: 0, ft: S.ft, w: S.w || 5, dmg: S.dmg, nm: S.nm };
    if (S.fx) T.fx = S.fx;
    if (S.sh === 'emanation') T.tok = t.id;
    else if (atTok) T.o = t.sz || 1; // TM1.10.1 (S12): from the edge of its space
    if (!atTok) {
      const q = fxSnap(T, p);
      T.x = q[0];
      T.y = q[1];
    }
    RPS.aim = T;
  }
  if (atTok) {
    if (S.sh !== 'emanation') T.ang = Math.atan2(p.y - t.y, p.x - t.x);
  } else if (S.sh === 'cube' && !first && !S.self) {
    const dx = p.x - T.x,
      dy = p.y - T.y;
    if (Math.hypot(dx, dy) > CELL * 0.3) T.ang = Math.atan2(dy, dx);
  } else if (S.sh !== 'cube') {
    const q = fxSnap(T, p);
    T.x = q[0];
    T.y = q[1];
  }
  vs.LIVE = { ...(vs.LIVE || {}), tpl: T };
  draw();
  return true;
}
export function rpPointer() {
  const pts = new Map();
  let pinch = null,
    hold = 0;
  const setHover = (p) => {
    if (RPS.mode !== 'move') {
      if (vs.hoverDoor >= 0 || vs.hoverChest >= 0 || vs.hoverLink >= 0) {
        vs.hoverDoor = vs.hoverChest = vs.hoverLink = -1;
        draw();
      }
      return;
    }
    const t = tokAt(p),
      mine = !!(t && t.id === RPS.tok),
      h = t ? -1 : doorAt(p),
      hl = t || h >= 0 ? -1 : linkAt(p),
      hlt = hl >= 0 ? linkTarget(mapScene.objects[hl], p) : undefined,
      hc = t || h >= 0 || hl >= 0 ? -1 : chestAt(p);
    if (h !== vs.hoverDoor || hl !== vs.hoverLink || hlt !== vs.hoverLinkT || hc !== vs.hoverChest) {
      vs.hoverDoor = h;
      vs.hoverLink = hl;
      vs.hoverLinkT = hlt;
      vs.hoverChest = hc;
      draw();
    }
    view.classList.toggle('door', mine || h >= 0 || hl >= 0 || hc >= 0);
  };
  const use = (p) => {
    const i = doorAt(p),
      li = i >= 0 ? -1 : linkAt(p),
      ci = i >= 0 || li >= 0 ? -1 : chestAt(p),
      k = i >= 0 ? i : li >= 0 ? li : ci;
    if (k < 0) return false;
    rpSend({ t: 'use', i: k, x: p.x, y: p.y });
    return true;
  };
  view.addEventListener('pointerdown', (e) => {
    if (!V.loaded || RPS.ended) return;
    try {
      view.setPointerCapture(e.pointerId);
    } catch (_) {}
    const p = toWorldPt(e);
    pts.set(e.pointerId, p);
    clearTimeout(hold);
    if (pts.size === 2) {
      if (RPS.ptr && RPS.ptr.tok) {
        RPS.drag = null;
        if (vs.LIVE) vs.LIVE = { ...vs.LIVE, drag: null };
      }
      RPS.ptr = null;
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, z: vs.zoom };
      return;
    }
    if (pts.size > 2) return;
    // TM1.25.2 (F18): a right-click stops Ping and Measure (the contextmenu below puts the mode back)
    if (e.button === 2 && (RPS.mode === 'ping' || RPS.mode === 'ruler')) {
      pts.delete(e.pointerId);
      return;
    }
    // TM0.9.1: with a mouse, the spell area already follows the pointer: a click casts it there, a right-click cancels
    if (RPS.mode === 'spell' && e.pointerType === 'mouse') {
      pts.delete(e.pointerId);
      if (e.button === 2) {
        rpSpellCancel();
        return;
      }
      if (e.button !== 0) return;
      if (rpAimAt(p, !RPS.aim || !spellAtTok())) rpCastNow();
      return;
    }
    const t = tokAt(p),
      mine = RPS.mode === 'move' && t && t.id === RPS.tok ? t : null;
    const P = (RPS.ptr = {
      id: e.pointerId,
      sx: p.sx,
      sy: p.sy,
      px: vs.panX,
      py: vs.panY,
      moved: false,
      tok: mine,
      t0: mine ? [mine.x, mine.y] : null,
      alt: e.altKey,
      mode: RPS.mode,
    });
    cancelFrame(vs.snapAnim);
    cancelFrame(RPS.gl);
    if (P.mode === 'spell') {
      {
        const S = RPS.spell.sh;
        P.aim = rpAimAt(p, !RPS.aim || !(S === 'cone' || S === 'line' || S === 'emanation'));
      }
      if (P.aim) rpPop(null);
    } else if (P.mode === 'ruler') {
      const c = snapC(p);
      P.r0 = c;
      PRUL.set('me', { pts: [c, c], lv: mapScene.cur });
      draw();
    } else if (P.mode === 'move' && !mine && e.pointerType !== 'mouse')
      hold = setTimeout(() => {
        if (RPS.ptr === P && !P.moved) {
          P.held = 1;
          rpSend({ t: 'ping', x: p.x, y: p.y });
        }
      }, 650);
  }); // tap and hold = ping
  view.addEventListener('pointermove', (e) => {
    if (!V.loaded) return;
    const p = toWorldPt(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()],
        d = Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1;
      setZoom((pinch.z * d) / pinch.d, (a.sx + b.sx) / 2, (a.sy + b.sy) / 2);
      return;
    }
    const P = RPS.ptr;
    if (!P || P.id !== e.pointerId) {
      if (e.pointerType === 'mouse' && RPS.mode === 'spell' && RPS.spell && RPS.spell.sh && RPS.tok) {
        const t = tokById(RPS.tok);
        if (t && t.lv === mapScene.cur) rpAimAt(p, !RPS.aim || !spellAtTok()); // TM0.9.1: the area follows the mouse
        return;
      }
      if (e.pointerType === 'mouse') setHover(p);
      return;
    }
    const dx = p.sx - P.sx,
      dy = p.sy - P.sy;
    if (!P.moved && Math.hypot(dx, dy) > 6) {
      P.moved = true;
      clearTimeout(hold);
      if (P.mode === 'move') view.classList.add('grab');
    }
    if (!P.moved) return;
    if (P.mode === 'spell' && P.aim) {
      rpAimAt(p, false);
      return;
    }
    if (P.mode === 'ruler') {
      const c = snapC(p);
      PRUL.set('me', { pts: [P.r0, c], lv: mapScene.cur });
      const now = performance.now();
      if (now - RPS.rulAt > 90) {
        RPS.rulAt = now;
        rpSend({ t: 'ruler', pts: [P.r0, c] });
      }
      draw();
      return;
    }
    if (P.tok) {
      const t = P.tok,
        x = Math.max(0, Math.min(mapScene.cols * CELL, p.x)),
        y = Math.max(0, Math.min(mapScene.rows * CELL, p.y)),
        to = snapTok(x, y, t.sz);
      RPS.drag = { id: t.id, from: P.t0, to, path: pbFor(t, P.t0, to) };
      vs.LIVE = { ...(vs.LIVE || {}), drag: RPS.drag };
      const now = performance.now();
      if (now - RPS.dragAt > 90) {
        RPS.dragAt = now;
        rpSend({ t: 'drag', id: t.id, x, y });
      }
      draw();
      return;
    }
    vs.panX = P.px + dx;
    vs.panY = P.py + dy;
    viewChanged();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    clearTimeout(hold);
    const P = RPS.ptr;
    if (!P || P.id !== e.pointerId) return;
    RPS.ptr = null;
    view.classList.remove('grab');
    const p = toWorldPt(e),
      cancel = e.type === 'pointercancel';
    if (P.mode === 'spell') {
      if (P.aim && !cancel) {
        if (RPS.spell.sh === 'emanation') {
          rpCastBar();
          return;
        }
        rpPop('cast');
      }
      return;
    }
    if (P.mode === 'ruler') {
      PRUL.delete('me');
      rpSend({ t: 'ruler', pts: null });
      draw();
      return;
    }
    if (P.mode === 'ping') {
      if (!P.moved && !cancel) rpSend({ t: 'ping', x: p.x, y: p.y });
      else if (P.moved) snapPan(true);
      return;
    }
    if (P.tok) {
      const D = RPS.drag;
      RPS.drag = null;
      if (vs.LIVE) vs.LIVE = { ...vs.LIVE, drag: null };
      if (P.moved && D && !cancel) {
        const t = P.tok;
        rpSend({ t: 'move', id: t.id, x: D.to[0], y: D.to[1] });
        t.x = D.to[0];
        t.y = D.to[1];
      }
      draw();
      return;
    }
    if (P.moved) {
      snapPan(true);
      return;
    }
    if (cancel || P.held) return;
    if (P.alt) {
      rpSend({ t: 'ping', x: p.x, y: p.y });
      return;
    }
    use(p);
  };
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', up);
  view.addEventListener('pointerleave', () => {
    if (vs.hoverDoor >= 0 || vs.hoverChest >= 0 || vs.hoverLink >= 0) {
      vs.hoverDoor = vs.hoverChest = vs.hoverLink = -1;
      view.classList.remove('door');
      draw();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('sndPanel').hidden) showSndPanel(false);
      else if (RPS.mode === 'spell') rpSpellCancel();
      else if (RPS.mode !== 'move') rpMode('move');
    }
  });
  view.addEventListener('contextmenu', (e) => {
    if (RPS.mode === 'spell') return e.preventDefault(); // TM0.9.1: a right-click cancels the spell instead
    if (RPS.mode === 'ping' || RPS.mode === 'ruler') return (e.preventDefault(), rpMode('move'));
    // TM1.17.0 (H): right-click one of your own lasting spells → Remove
    const T = V.loaded && RPS.tok ? tplAt(toWorldPt(e)) : null;
    if (!T || T.own !== RPS.tok) return;
    e.preventDefault();
    $('rpTplMenu')?.remove();
    const m = mkEl('div', 'rpPop');
    m.id = 'rpTplMenu';
    Object.assign(m.style, { left: e.clientX + 'px', top: e.clientY + 'px', bottom: 'auto', transform: 'translate(-50%,-110%)', width: 'auto', padding: '6px' });
    const b = mkEl('button', null, 'Remove ' + (T.nm || 'this spell'));
    b.onclick = () => {
      m.remove();
      rpSend({ t: 'spellDel', id: T.id });
    };
    m.append(b);
    document.body.append(m);
    setTimeout(() => addEventListener('pointerdown', (ev) => !m.contains(ev.target) && m.remove(), { once: true }), 0);
  });
  let vw = view.clientWidth,
    vh = view.clientHeight; // phone turned / window resized: keep the same spot in the middle
  window.addEventListener('resize', () => {
    const w = view.clientWidth,
      h = view.clientHeight;
    if (V.loaded && (w !== vw || h !== vh)) {
      vs.panX += (w - vw) / 2;
      vs.panY += (h - vh) / 2;
      const c = CELL * vs.zoom;
      vs.panX = Math.round(vs.panX / c) * c;
      vs.panY = Math.round(vs.panY / c) * c;
      viewChanged();
    }
    vw = w;
    vh = h;
  });
  view.addEventListener(
    'wheel',
    (e) => {
      if (!V.loaded) return;
      const p = toWorldPt(e);
      setZoom(vs.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.sx, p.sy);
    },
    { passive: false },
  );
}
linkRemote({ rps: RPS, rpTvSend, rpSend }); // TM0.9.1: rpInitPrompt is in player-3.js
