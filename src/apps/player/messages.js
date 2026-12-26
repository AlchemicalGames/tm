// What a remote player's page does with each message from the DM table (the schema in net/schema.js already let it in).
import { rpSpellList } from './modes.js';
import { rpSeen, rpStateSfx } from './sounds.js';
import { rpCentre, rpGlide } from './controls.js';
import { lookMsg } from './join-look.js';
import { rpRoster } from './join-card.js';
import { RPS, later, rpSend } from './state.js';
import { rpChip, rpShowCard, rpSndChip, rpStat } from './status.js';
import { rpEnd, rpTwin } from './page.js';
import { ask } from '../../plugins/host.js';
import { RP } from '../table/net-link.js';
import { cbRender } from '../table/combat/turns.js';
import { PICS, picSet } from '../table/tokens/pictures.js';
import { pingSfx, sparkleSfx, trapSfx } from '../table/sound/effects.js';
import { $, draw, openMap, PRUL, toast, tokById, TV, tvOnTv, V, cam, scr, viewChanged, viewRect } from '../table/table.js';
import { APP_VERSION } from '../../core/version.js';
import { otherVersion } from '../../net/patch.js';
import { mapScene, trapKind } from '../../engine/scene/index.js';

export function rpRecv(m) {
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
  scr.netRx = (scr.netRx || 0) + 1; // the Speed test notes frames an update arrived in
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
    case 'wait': // the DM asks before letting players in
      rpStat('Waiting for the DM to let you in\u2026');
      return;
    case 'twin':
      rpTwin();
      return;
    case 'roster':
      if (RPS.lobby) rpRoster(m.list, m.taken, m.camp, m.nameOk === true);
      return;
    case 'welcome':
      if (RPS.dropped) toast('Back at the table. The map shows what the DM has; anything you did as the connection dropped may not have happened.', true);
      RPS.dropped = false;
      RPS.joined = true;
      RPS.lobby = false;
      RPS.tok = typeof m.tok === 'string' ? m.tok : null;
      // their token look and theme colour (join-look.js); taking a saved character, only the theme they picked here
      if (!RPS.claim && lookMsg()) rpSend(lookMsg());
      else if (RPS.claim && (RPS.th || (RPS.look && RPS.look.th))) rpSend({ t: 'look', th: RPS.th || RPS.look.th });
      if (typeof m.name === 'string' && m.name) {
        RPS.name = m.name;
        try {
          const k = 'tm1:rp-' + RP.code,
            o = JSON.parse(sessionStorage.getItem(k) || 'null');
          if (o) {
            o.name = m.name;
            sessionStorage.setItem(k, JSON.stringify(o));
          }
        } catch { /* nothing more to do */ }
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
      if (m.k === RPS.tok) return; // their own ruler comes back from the DM a moment late: it's drawn here already
      if (m.pts) PRUL.set(m.k, { pts: m.pts, lv: m.lv, ...(typeof m.c === 'string' ? { c: m.c } : {}) });
      else PRUL.delete(m.k);
      draw();
      return;
    case 'wls':
      ask('remoteMessage', m); // the wildlife plug-in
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
      } catch { /* nothing more to do */ }
      break;
    }
    case 'ping':
      if (V.loaded && rpSeen(m.x, m.y)) pingSfx();
      break;
    case 'spark':
      if (V.loaded && !m.small && rpSeen(m.x, m.y)) sparkleSfx();
      break;
    case 'wxf':
      ask('remoteMessage', m); // the weather plug-in (thunder after the flash)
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
    keep = same ? { zoom: cam.zoom, panX: cam.panX, panY: cam.panY } : null; // same map, something revealed: keep the view
  TV.mapId = m.id;
  TV.sig = '';
  TV.openSig = '';
  RPS.raw = m.raw;
  if (!same) RPS.tplSeen = null;
  if (!openMap(m.raw, m.name, { lvl: Number.isInteger(m.lvl) ? m.lvl : 0, tokens: same ? V.tokens : [] })) return;
  $('mapName').hidden = true;
  if (keep) {
    cam.zoom = keep.zoom;
    cam.panX = keep.panX;
    cam.panY = keep.panY;
    viewChanged();
  } else RPS.centered = false;
  $('rpCard').hidden = true;
  $('rpBar').hidden = false;
  if (!RPS.tplSeen) RPS.tplSeen = new Set();
  rpSndChip();
  draw();
}
later.recv = rpRecv;
