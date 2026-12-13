// TM1.0: the screen layout in remote play (LOCKED design: tm1/mockups/hud-1.0-mockup.html). One bar style everywhere:
//   top-left     the clock bar: period word, sky dial, a divider, "Wind 3" and an arrow pointing where it blows
//   top-centre   the initiative bar (the table's #cbBar, restyled), or "Exploring" out of combat
//   bottom-left  the dice bar (tray.js: two rows of dice, a narrow Last roll box, the Roll pill floating above)
//   bottom-mid   the Action bar (dnd plug-in)
//   bottom-right four equal buttons, Sheet · Rules / Tools · Log, each opening the one right-hand panel
// Also the interface size step-down so the bottom row always fits (--ui), and the phone layout on narrow screens.
import { TABLE } from '../table-api.js';
import { PL, active, uiK } from './state.js';
import { pluginModules } from '../host.js'; // TM1.19.0: a player's wind plug-in loads later (none yet: no wind)
import { stage } from './state.js';
let SIDE = null; // TM1.21.0 (C): the list of right sidebars (DM only; loaded late so players don't download it)

const ICON = {
  sheet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="9" r="2.6"/><path d="M8 17c.6-2.2 2.1-3.2 4-3.2s3.4 1 4 3.2"/></svg>',
  rules: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 4.5C5 3 8 3 10 4.5 12 3 15 3 17 4.5v11c-2-1.5-5-1.5-7 0-2-1.5-5-1.5-7 0z M10 4.5v11"/></svg>',
  tools: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 1 5-5l-2.5 2.5.5 2 2 .5z"/></svg>',
  set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/><circle cx="12" cy="12" r="6.5"/></svg>',
  log: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4h12M4 8h12M4 12h8M4 16h5"/></svg>',
};
const TOOL_ICON = {
  anim: '<path d="M4 15c3-1 4-6 7-6s3 3 5 2M4 6h3M5 10h2"/>',
  measure: '<path d="M3 14 14 3l3 3L6 17z M7 10l2 2M10 7l2 2"/>',
  ping: '<circle cx="10" cy="10" r="2.5"/><circle cx="10" cy="10" r="6.5" opacity=".6"/>',
  find: '<circle cx="10" cy="10" r="6"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4"/>',
  dmview: '<path d="M1.5 10S5 4 10 4s8.5 6 8.5 6S15 16 10 16 1.5 10 1.5 10z"/><circle cx="10" cy="10" r="2.5"/>',
  sound: '<path d="M3 8v4h3l4 3.5V4.5L6 8z M13.5 7.5a3.5 3.5 0 0 1 0 5"/>',
  zin: '<circle cx="9" cy="9" r="6"/><path d="M9 6v6M6 9h6M14 14l4 4"/>',
  zout: '<circle cx="9" cy="9" r="6"/><path d="M6 9h6M14 14l4 4"/>',
  full: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/>',
  area: '<circle cx="10" cy="10" r="7"/><path d="M10 3v14M3 10h14" opacity=".5"/>',
  win: '<rect x="3" y="4" width="14" height="12" rx="2"/><path d="M3 8h14"/>',
  clear: '<path d="M4 16h12M6 16l1-9h6l1 9M8 7V4h4v3"/>',
  tokens: '<circle cx="7" cy="8" r="3"/><circle cx="14" cy="11" r="3"/><path d="M2 17c1-3 3-4 5-4M10 18c1-2 2.5-3 4-3s3 1 4 3"/>',
};

const H = { built: false, open: '', panels: {}, wind: '', phone: false, cb: null };
/** Where other plug-ins add a right-hand panel: { open(), close(), isOpen() } by name (sheet, rules, tools, log). */
export function setPanel(name, p) {
  H.panels[name] = p;
}

export function buildHud() {
  if (H.built) return;
  H.built = true;
  document.body.classList.add('hud' + (PL.role === 'dm' ? 'Dm' : 'Pl'));
  // the clock bar: the clock chip (clock-ui.js puts it in here), a divider and the wind
  const clock = document.createElement('div');
  clock.id = 'hudClock';
  clock.className = 'hudBar';
  clock.hidden = true;
  clock.innerHTML = '<div id="hudClockIn"></div><span class="hudSplit"></span><span id="hudWind" title=""></span>';
  document.body.append(clock);
  const ex = document.createElement('div');
  ex.id = 'hudExplore';
  ex.className = 'hudBar';
  ex.hidden = true;
  ex.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#f3dcab" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5z" fill="#f3dcab33"/></svg>Exploring';
  document.body.append(ex);
  const btns = document.createElement('div');
  btns.id = 'hudBtns';
  btns.className = 'hudBar';
  btns.hidden = true;
  btns.innerHTML = [['sheet', 'Sheet', 'Character sheet (S)'], ['rules', 'Rules', 'Game rules (C)'], ['tools', 'Tools', PL.role === 'dm' ? 'Tools: measure, spell areas, ping, creatures' : 'Tools: measure, ping, find me, the DM’s view'], ['set', 'Settings', PL.role === 'dm' ? 'Settings (,)' : 'Settings: size, motion, picture, sound, your dice, theme colour'], ['log', 'Log', 'Game log (L)']]
    .map(([k, n, t]) => `<button type="button" class="hudBig" data-p="${k}" title="${t}" aria-label="${n}">${ICON[k]}<span>${n}</span></button>`).join('');
  btns.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (b) openPanel(b.dataset.p);
  });
  // TM1.17.0: on the DM table the four buttons sit in the DM toolbar (its menus left, the buttons right); a player's
  // page has them alone at the top right
  const dmBar = PL.role === 'dm' && document.getElementById('bar');
  (dmBar || document.body).append(btns);
  setPanel('tools', toolsPanel('tools'));
  // TM1.25.1: the DM's Settings button opens the table's Settings (which gets the table switches that were in Tools)
  if (PL.role === 'dm') setPanel('set', domPanel('gridPanel', () => (dmSettingsRows(), TABLE.$('gridSetBtn').click())));
  else setPanel('set', toolsPanel('set'));
  setPanel('log', {
    open: () => stage().then((s) => s.toggleLog(true)),
    close: () => PL.stage && PL.stage.toggleLog(false),
    isOpen: () => !!document.getElementById('plLog'),
  });
  if (PL.role === 'dm') {
    setPanel('rules', domPanel('rulesPanel', () => TABLE.$('rulesBtn') && TABLE.$('rulesBtn').click()));
  }
  addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('hudOn') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (PL.role === 'player' && (e.key === 's' || e.key === 'S')) openPanel('sheet');
    else if (PL.role === 'player' && (e.key === 'c' || e.key === 'C')) openPanel('rules');
    // TM1.0.5 (item 16): the keys the players' Tools panel shows now work (R measure, P ping, F find me, + and − zoom)
    else if (PL.role === 'player' && /^[rpf+=_-]$/i.test(e.key)) {
      const k = e.key.toLowerCase();
      if (k === 'r') TABLE.rpMode(TABLE.RPS.mode === 'ruler' ? 'move' : 'ruler');
      else if (k === 'p') TABLE.rpMode(TABLE.RPS.mode === 'ping' ? 'move' : 'ping');
      else if (k === 'f') TABLE.rpCentre(false);
      else TABLE.setZoom(k === '+' || k === '=' ? TABLE.vs.zoom * 1.25 : TABLE.vs.zoom / 1.25);
    }
    else if (e.key === 'l' || e.key === 'L') {
      if (PL.role === 'dm') return; // L is the DM table's TV lock
      openPanel('log');
    } else if (e.key === 'Escape' && H.open) closeAll();
  });
  addEventListener('keyup', () => setTimeout(toolSync, 0)); // M, P, A and Esc light or unlight the Tools rows
  addEventListener('resize', fit);
  addEventListener('tm1:hudclose', closeAll); // TM1.0.8.1: the DM table opened a side window of its own (bar-104.js)
  // TM1.21.0 (C): the corner panels are one member of the list of right sidebars (the DM's Rules panel is its own member)
  if (PL.role === 'dm') import('../../ui/side-panel.js').then((m) => ((SIDE = m), m.sideRegister('hud', { isOpen: () => Object.entries(H.panels).some(([k, q]) => k !== 'rules' && k !== 'set' && q.isOpen()), close: () => closeAll('rules', 'set') })));
}

/** A panel that is an element of the table's own (the DM's Rules panel): open by its button, close by hiding it. */
function domPanel(id, open) {
  return {
    open,
    close: () => {
      const el = TABLE.$(id);
      if (el) el.hidden = true; // hidden, not toggled: its button acts a moment later
      const b = TABLE.$('rulesBtn');
      if (b) b.classList.remove('on');
    },
    isOpen: () => {
      const el = TABLE.$(id);
      return !!(el && !el.hidden);
    },
  };
}

/** Open one right-hand panel (the same button again closes it); any other right-hand panel closes first. */
export function openPanel(name) {
  const p = H.panels[name];
  const wasOpen = p && p.isOpen();
  closeAll();
  if (PL.role === 'dm' && TABLE.closePanels) TABLE.closePanels(); // the DM table's own right-hand panels
  if (!p || wasOpen) return syncBtns();
  H.open = name;
  if (name !== 'rules' && !(name === 'set' && PL.role === 'dm') && SIDE) SIDE.sideOpened('hud');
  Promise.resolve(p.open()).then(syncBtns);
  syncBtns();
}
export function closeAll(keep = '', keep2 = '') {
  for (const k in H.panels) {
    const p = H.panels[k];
    if (k === keep || k === keep2) continue;
    try {
      if (p.isOpen()) p.close();
    } catch (e) {
      console.error(e);
    }
  }
  H.open = '';
  syncBtns();
}
function syncBtns() {
  for (const b of document.querySelectorAll('#hudBtns [data-p]')) {
    const p = H.panels[b.dataset.p];
    b.classList.toggle('on', !!(p && p.isOpen()));
  }
}

// TM1.25.1 (Hugh): Tools and Settings are two sidebars. Tools: the map tools (lit while on, stopped when the sidebar
// closes). Settings (players): size, motion, picture, speed test, sound, zoom, full screen, windows, then what other
// plug-ins add (Your dice and Theme colour from the dnd plug-in). The DM's Settings button opens the table's Settings.
const EXTRA = [];
/** Another plug-in's rows at the end of a player's Settings: { html() → string, click(e) → true when handled }. */
export function setExtra(x) {
  if (!EXTRA.length) document.addEventListener('tm1:setredraw', () => H.panels.set && H.panels.set.isOpen() && H.panels.set.open());
  EXTRA.push(x);
  const p = H.panels.set;
  if (p && p.isOpen()) p.open();
}
const RP = () => TABLE.RPS || {};
const toolOn = (k) => (PL.role === 'dm'
  ? { measure: 'ruler', ping: 'ping', area: 'tpl' }[k] === (TABLE.vs && TABLE.vs.vTool)
  : { measure: 'ruler', ping: 'ping' }[k] === RP().mode);
/** Measure and Ping stop when the Tools sidebar closes (spell areas stop with their own panel). */
function toolsStop() {
  if (PL.role === 'dm') {
    if (TABLE.vs && ['ruler', 'ping'].includes(TABLE.vs.vTool) && TABLE.setTool) TABLE.setTool(null);
  } else if (['ruler', 'ping'].includes(RP().mode) && TABLE.rpMode) TABLE.rpMode('move');
}
function toolSync() {
  const el = document.getElementById('hudTools');
  if (el && !el.hidden) for (const b of el.querySelectorAll('.tl[data-k]')) b.classList.toggle('on', toolOn(b.dataset.k));
}
function animItem() {
  return ['anim', PL.fxOff ? 'Animations: off (turn on)' : 'Animations: on (turn off)', '', () => {
    PL.fxOff = !PL.fxOff;
    try {
      TABLE.prefs.setItem('fxOff', PL.fxOff ? '1' : '0');
    } catch {
      // kept for this session only
    }
    TABLE.tvPush();
    TABLE.toast(PL.fxOff ? 'Animations are off on every screen.' : 'Animations are on.', true);
  }];
}
// TM1.0: ground statuses and footprints stay until the DM clears them
const clearItem = () => ['clear', 'Clear blood, ash and prints', '', () => {
  if (TABLE.goreReset) TABLE.goreReset();
  TABLE.tokChanged();
  TABLE.draw();
  TABLE.toast('The ground is clean again.', true);
}];
const winReset = () => import('../../ui/float-win.js').then((m) => (m.resetWindows(), TABLE.toast('Every window is back in its place.', true)));
/** The DM's Settings (Look tab) gets the table's own switches that were in Tools. */
function dmSettingsRows() {
  const sec = document.querySelector('#gridPanel section[data-gs="look"]');
  if (!sec || document.getElementById('dmTable')) return;
  const box = document.createElement('div');
  box.id = 'dmTable';
  const items = [['full', 'Full screen (F)', '', () => TABLE.$('fsBtn').click()], ['win', 'Put all windows back', '', winReset], clearItem(), animItem()];
  const draw = () => (box.innerHTML = '<h2 style="margin-top:12px">Table</h2><div class="row" style="display:flex;flex-wrap:wrap;gap:6px">' + items.map(([k, n], i) => `<button type="button" data-ti="${i}">${k === 'anim' ? (PL.fxOff ? 'Animations: off' : 'Animations: on') : n}</button>`).join('') + '</div>');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ti]');
    if (!b) return;
    items[+b.dataset.ti][3]();
    draw();
  });
  draw();
  sec.append(box);
}

function toolsPanel(kind) {
  let el = null;
  const dm = () => PL.role === 'dm';
  const set = kind === 'set';
  const items = () => (dm()
    ? [['measure', 'Measure', 'M', () => TABLE.$('rulerBtn').click()], ['area', 'Spell areas', 'A', () => TABLE.$('tplBtn').click()],
      ['ping', 'Ping', 'P', () => TABLE.$('pingBtn').click()], ['tokens', 'Creatures', 'K', () => TABLE.$('tokBtn').click()]]
    : set
      ? [['sound', 'Sound', '', () => { TABLE.showSndPanel(TABLE.$('sndPanel').hidden); TABLE.sfxCtx(); }],
        ['zin', 'Zoom in', '+', () => TABLE.setZoom(TABLE.vs.zoom * 1.25)], ['zout', 'Zoom out', '−', () => TABLE.setZoom(TABLE.vs.zoom / 1.25)],
        ['full', 'Full screen', '', () => TABLE.toggleFull()]]
      : [['measure', 'Measure', 'R', () => TABLE.rpMode(RP().mode === 'ruler' ? 'move' : 'ruler')], ['ping', 'Ping', 'P', () => TABLE.rpMode(RP().mode === 'ping' ? 'move' : 'ping')],
        ['find', 'Find me', 'F', () => TABLE.rpCentre(false)], ['dmview', 'Go to DM’s view', '', () => RP().dm && TABLE.rpGlide(RP().dm.r)]]);
  const tl = (k, n, key, attr) => `<button type="button" class="tl" ${attr}${k ? ` data-k="${k}"` : ''}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6">${TOOL_ICON[k] || TOOL_ICON.win}</svg>${n}${key ? `<kbd>${key}</kbd>` : ''}</button>`;
  return {
    open() {
      if (!el) {
        el = document.createElement('div');
        el.id = set ? 'hudSet' : 'hudTools';
        el.className = 'hudPanel';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-label', set ? 'Settings' : 'Tools');
        // TM1.0.5 (item 19): the interface size, live while dragging; saved on this screen only (tm1:ui)
        el.addEventListener('input', (e) => {
          if (!e.target.matches('#hudUi') || !TABLE.uiScale) return;
          TABLE.uiScale.set(+e.target.value / 100);
          uiSync(el);
        });
        el.addEventListener('click', (e) => {
          if (e.target.closest('.x')) return openPanel(kind);
          for (const x of EXTRA) if (x.click(e)) return;
          // TM1.17.0 (J): the next d20 rolled from the sheet (the DM's; players have it on the dice bar since TM1.25.1)
          const nx = e.target.closest('[data-nx]');
          if (nx) {
            if (+nx.dataset.nx) document.body.dataset.nextAdv = nx.dataset.nx;
            else delete document.body.dataset.nextAdv;
            return nextSync(el);
          }
          if (e.target.closest('#hudWinReset')) return void winReset();
          // TM1.19.1 (Hugh): a player's own frame rate, 60 by default; it drives Settings → Speed's tick box (kept in
          // this browser as tm1:fps60, which also sets the frame limit)
          const rq = e.target.closest('[data-rq]');
          if (rq) {
            const sel = TABLE.$('rqSel');
            if (sel) {
              sel.value = rq.dataset.rq;
              sel.dispatchEvent(new Event('change'));
            }
            return fpsSync(el);
          }
          if (e.target.closest('#hudSpeed') && TABLE.speedRun) {
            const b = e.target.closest('#hudSpeed');
            b.disabled = true;
            el.querySelector('#hudSpeedOut').innerHTML = '';
            TABLE.speedRun((f) => (el.querySelector('#hudSpeedP').textContent = Math.round(f * 100) + '%'))
              .then((r) => {
                el.querySelector('#hudSpeedOut').innerHTML = r.html;
                el.querySelector('#hudSpeedP').textContent = '';
                document.body.dataset.speed = JSON.stringify(r.s);
              })
              .catch(() => (el.querySelector('#hudSpeedP').textContent = 'The speed test could not run.'))
              .finally(() => (b.disabled = false));
            return;
          }
          const fp = e.target.closest('[data-fps]');
          if (fp) {
            const chk = TABLE.$('fps60Chk');
            if (chk) {
              chk.checked = fp.dataset.fps === '60';
              chk.dispatchEvent(new Event('change'));
            }
            return fpsSync(el);
          }
          if (e.target.closest('#hudUiAuto') && TABLE.uiScale) {
            TABLE.uiScale.set('auto');
            return uiSync(el);
          }
          const b = e.target.closest('[data-i]');
          if (!b) return;
          const it = items()[+b.dataset.i];
          if (!it) return;
          // spell areas, creatures and sound open their own sidebar; measure and ping stay lit here while on
          if (['area', 'tokens', 'sound'].includes(it[0])) closeAll();
          it[3]();
          setTimeout(toolSync, 0);
        });
        document.body.append(el);
        addEventListener('tm1:nextd20', () => nextSync(el));
      }
      el.innerHTML = `<div class="hd">${set ? ICON.set : ICON.tools}<span>${set ? 'Settings' : 'Tools'}</span><button class="x" aria-label="Close" title="Close">×</button></div>` +
        (set && TABLE.uiScale ? '<div class="uiRow"><label for="hudUi">Size</label><input type="range" id="hudUi" min="70" max="250" step="5" aria-label="Interface size"><b id="hudUiV"></b><button type="button" id="hudUiAuto" title="Back to the size that fits this window">Auto</button></div>' : '') +
        (dm() ? '<div class="nxRow" title="The next d20 you roll from a sheet">Next d20<button type="button" data-nx="0">Normal</button><button type="button" data-nx="1" title="Advantage: roll two d20s, keep the higher">▲ Adv.</button><button type="button" data-nx="-1" title="Disadvantage: roll two d20s, keep the lower">▼ Dis.</button></div>' : '') +
        (!set ? '' : '<div class="nxRow" title="How often your screen redraws the map. 30 is much lighter: try it if the map stutters or your device gets hot.">Motion<button type="button" data-fps="60">Smooth (60)</button><button type="button" data-fps="30">Lighter (30)</button></div>' +
          // TM1.20.0 (F): the same Picture quality choice as the DM's (Auto is lighter on 4K), and the Speed test
          '<div class="nxRow" title="Draw the map at fewer pixels and let the screen scale it up. Auto is much lighter on 4K screens.">Picture<button type="button" data-rq="auto">Auto</button><button type="button" data-rq="1">Full</button><button type="button" data-rq=".75">75%</button><button type="button" data-rq=".5">50%</button></div>' +
          '<div class="nxRow" title="A 20-second pan and zoom over this map that shows how long your frames take (the DM has the same test in Settings → Speed)">Speed<button type="button" id="hudSpeed">Speed test</button><span id="hudSpeedP"></span></div><div id="hudSpeedOut"></div>') +
        items().map(([k, n, key], i) => tl(k, n, key, `data-i="${i}"`)).join('') +
        (set ? tl('', 'Put all windows back', '', 'id="hudWinReset" title="Every window you moved or resized goes back where it started"') + EXTRA.map((x) => x.html()).join('') : '');
      el.hidden = false;
      uiSync(el);
      nextSync(el);
      fpsSync(el);
      toolSync();
    },
    close() {
      if (!el || el.hidden) return;
      el.hidden = true;
      if (!set) toolsStop();
    },
    isOpen: () => !!(el && !el.hidden),
  };
}

function nextSync(el) {
  const v = +document.body.dataset.nextAdv || 0;
  for (const b of el.querySelectorAll('[data-nx]')) b.classList.toggle('on', +b.dataset.nx === v);
}
function fpsSync(el) {
  const chk = TABLE.$('fps60Chk'),
    v = chk && !chk.checked ? '30' : '60';
  for (const b of el.querySelectorAll('[data-fps]')) b.classList.toggle('on', b.dataset.fps === v);
  const rq = TABLE.$('rqSel');
  for (const b of el.querySelectorAll('[data-rq]')) b.classList.toggle('on', !!rq && b.dataset.rq === rq.value);
}
function uiSync(el) {
  const S = TABLE.uiScale;
  const r = el && el.querySelector('#hudUi');
  if (!S || !r) return;
  const auto = S.pref === 'auto';
  if (document.activeElement !== r) r.value = String(Math.round((auto ? S.auto : S.f) * 100));
  el.querySelector('#hudUiV').textContent = Math.round(S.f * 100) + '%';
  el.querySelector('#hudUiAuto').classList.toggle('on', auto);
}

/** Once a second (live.js tick): show or hide the layout, the wind, "Exploring", the phone layout. */
export function hudTick(on) {
  if (!H.built) return;
  if (document.body.classList.contains('hudOn') !== on) {
    document.body.classList.toggle('hudOn', on);
    dispatchEvent(new Event('tm1:ui')); // the interface size steps down when the layout needs it (ui-scale.js)
  }
  for (const id of ['hudClock', 'hudBtns']) document.getElementById(id).hidden = !on;
  const cb = document.getElementById('cbBar');
  const fighting = !!(cb && !cb.hidden && cb.querySelector('.cbI'));
  document.getElementById('hudExplore').hidden = !on || fighting || !!(cb && !cb.hidden);
  if (!on) {
    if (H.open) closeAll();
    return;
  }
  const w = windHTML();
  if (w !== H.wind) {
    H.wind = w;
    const el = document.getElementById('hudWind');
    el.innerHTML = w;
    el.title = windTitle();
  }
  syncBtns();
  toolSync();
  fit();
}

function windHTML() {
  const W = pluginModules.wind;
  if (!W) return '<span class="w0">No wind</span>';
  const { WD, windEff, windUnder } = W;
  if (!WD.on || windUnder()) return '<span class="w0">No wind</span>';
  const e = windEff();
  if (!e) return 'Wind <b>0</b>';
  const deg = ((WD.ta * 180) / Math.PI + 90).toFixed(0); // the arrow points where the wind blows (towards)
  return `Wind <b>${e}</b><svg class="arr" viewBox="0 0 20 20" style="transform:rotate(${deg}deg)"><path d="M10 3v13M5 8l5-5 5 5" fill="none" stroke="#f3dcab" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function windTitle() {
  const W = pluginModules.wind;
  if (!W) return 'No wind';
  const { WD, windEff, windUnder } = W;
  if (!WD.on) return 'No wind';
  if (windUnder()) return 'No wind here (indoors or underground)';
  const e = windEff();
  const NAME = ['calm', 'very light', 'light', 'medium', 'strong', 'gale'];
  const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const from = DIRS[((Math.round((WD.ta + Math.PI) / (Math.PI / 4)) % 8) + 8) % 8];
  return e ? `Wind ${e} (${NAME[e]}) from the ${from}` : 'Calm';
}

/**
 * The interface size steps down so the bottom row (dice, the centred Action bar) fits: the layout needs about 1540 px
 * at size 1 (TM1.17.0; apps/table/start.js). Phones and portrait tablets get the phone layout instead.
 */
export function fit() {
  const phone = innerWidth < 760 || (innerWidth < 900 && innerHeight > innerWidth);
  if (phone !== H.phone) {
    H.phone = phone;
    document.body.classList.toggle('hudPhone', phone);
    dispatchEvent(new Event('tm1:ui'));
  }
  const k = uiK();
  document.documentElement.style.setProperty('--hudK', String(k));
  topRow();
}
/**
 * TM1.0.6.1: on the DM table the Exploring / initiative bar sits in the top row, level with the clock and the toolbar:
 * centred on the screen when it fits, slid sideways into the gap between them when it doesn't, and only when the gap is
 * too small (a narrow window, a long initiative order) does it drop below the toolbar.
 */
let rowAt = 0;
function topRow() {
  if (PL.role !== 'dm' || Date.now() - rowAt < 400) return;
  rowAt = Date.now();
  const box = (id) => {
    const e = document.getElementById(id);
    return e && !e.hidden && e.getClientRects().length ? e.getBoundingClientRect() : null;
  };
  const mid = box('cbBar') || box('hudExplore');
  const bar = box('bar');
  const clock = box('hudClock');
  const root = document.documentElement.style;
  if (!mid) return;
  const L = clock ? clock.right + 10 : 0;
  const R = bar ? bar.left - 10 : innerWidth;
  const w = mid.width;
  const low = w > R - L;
  document.body.classList.toggle('hudLow', low);
  const x = low ? innerWidth / 2 : Math.min(Math.max(innerWidth / 2, L + w / 2), R - w / 2);
  root.setProperty('--hudMidX', Math.round(x) + 'px');
}
export const hudState = () => ({ open: H.open, phone: H.phone, panels: Object.keys(H.panels) });
export { active };
