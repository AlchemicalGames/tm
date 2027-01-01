// @ts-check
// The dnd plug-in: the SRD rules library and rule tooltips, roll buttons on monster stat cards with one-click
// damage, and player characters (a D&D Beyond PDF read in the player's browser, the in-app sheet, or a file; saved for
// the DM apart from maps and game saves) with the player's own sheet panel: HP, stats, rolls with their real bonuses,
// action/bonus/reaction, movement left, spells and slots, death saves, rests and opportunity attack prompts.
//
// Rules help, never enforce (tm1/feature-plan-after-0.7.md): every number can be changed by the DM, and by a player for
// their own character. Monster HP never reaches players.
//
// This file is always loaded and stays small. The DM table's part (dm.js), the rules library (library.js) and a
// player's part (player.js) are fetched when first needed; the join card's PDF reader (import.js) when a file is chosen.
import { provide } from '../host.js';
import { game, board, net, ui, library } from '../table-api.js';
import { framed } from './on-frame.js';
import { iconSvg } from '../../ui/icons.js';
import { loadLive } from '../play/index.js';
import { CLS } from '../../rules/blocks/cls.js';

/** What a feat adds to initiative that the sheet’s number doesn’t have (class-read.js initPlus). */
const initMore = (c) => (CLS.read && CLS.read.initPlus ? CLS.read.initPlus(c) : null);
export const DN = {
  role: '', // 'dm' or 'player'
  pending: null, // a player: the character read on the join card, sent once they have joined
  sent: '', // a player: the join (token) it was sent for
  sheet: null, // a player: the latest 'sheet' message (kept until the sheet part is loaded)
  btn: null, // a player: unused since TM1.0 (the Sheet button is the screen layout's)
  kept: /** @type {any} */ (null), // the DM: the open play a refresh of the page left (kept.js), until the play part takes it
  custom: null, // TM1.9.0, the DM: the custom abilities loaded into this game (custom.js)
};
// the Sheet button is the screen layout's (play plug-in, bottom-right); its right-hand panel is the sheet. The
// Action bar, save pop-ups and the movement lock are player-play.js (a player) and dm-play.js (the DM table).
let playPart = null;
function startPlay() {
  playPart ||= import('./player-play.js').then((m) => {
    m.playerPlayStart(DN, loadPlayer);
    return m;
  });
  return playPart;
}
let dmPlay = null;
let dmPlayReady = null;
function startDmPlay() {
  dmPlay ||= loadDm().then(() => import('./dm-play.js')).then((m) => {
    m.dmPlayStart(DN.kept);
    m.putBack(DN.kept);
    dmPlayReady = m;
    return m;
  });
  return dmPlay;
}
/** the DM's play part once remote play has started it (tests and the console). */
export const dmPlayNow = () => dmPlay;
export { startDmPlay }; // the Lab's table starts it at once
let dmPart = null;
let dmReady = null;
let playerPart = null;
/** The DM table's part: characters, the sheet, monster card rolls, turns and opportunity attacks. */
export function loadDm() {
  dmPart ||= import('./dm.js').then((m) => {
    m.dmStart();
    if (DN.kept) m.setTurnBegun(DN.kept.turn);
    dmReady = m;
    return m;
  });
  return dmPart;
}
/** A remote player's part: their sheet panel. */
export function loadPlayer() {
  playerPart ||= import('./player.js').then((m) => {
    m.playerStart(DN);
    return m;
  });
  return playerPart;
}
const dmNow = (fn) => loadDm().then(fn).catch((e) => console.error(e));
// Settings → Rules (the DM's D&D rules), kept in this browser; the DM part reads them (dm.js setHouse)
export const HOUSE_KEY = 'dnd-house';
/** the home page's Resume saved session leaves this one-time note for the DM table. */
export const RESUME_KEY = 'tm1:resume';
function houseControls() {
  const $ = (id) => document.getElementById(id);
  if (!$('hrPotion')) return;
  let h = {};
  try {
    h = JSON.parse(ui.prefs.getItem(HOUSE_KEY) || '{}') || {};
  } catch {
    /* the defaults */
  }
  $('hrPotion').value = ['a', 'b', 'f'].includes(h.potion) ? h.potion : 'b';
  $('hrShove').checked = h.shove !== 0;
  $('hrContest').checked = h.contest !== 0;
  $('hrDs').checked = h.ds === 1;
  $('hrAmmo').checked = h.ammo === 1;
  $('hrFin').checked = h.fin !== 0; // Finisher Animations, on by default
  if ($('hrEndq')) $('hrEndq').checked = h.endq !== 0; // ask to end combat on the last kill, on by default
  const save = () => {
    const v = { potion: $('hrPotion').value, shove: $('hrShove').checked ? 1 : 0, contest: $('hrContest').checked ? 1 : 0, ds: $('hrDs').checked ? 1 : 0, ammo: $('hrAmmo').checked ? 1 : 0, fin: $('hrFin').checked ? 1 : 0, endq: !$('hrEndq') || $('hrEndq').checked ? 1 : 0 };
    ui.prefs.setItem(HOUSE_KEY, JSON.stringify(v));
    if (dmReady) dmReady.setHouse(v);
  };
  for (const id of ['hrPotion', 'hrShove', 'hrContest', 'hrDs', 'hrAmmo', 'hrFin', 'hrEndq']) $(id) && $(id).addEventListener('change', save);
}

// the campaign being hosted: its icon and name in the top bar, Game → Finish map, and opening another
// map asks first (dnd/camp.js, with the DM part)
const camp = () => loadDm().then(() => import('./camp.js'));
function campaignBar() {
  if (!library.campaign || !library.campaign()) return;
  let info = {};
  try {
    info = JSON.parse(ui.prefs.getItem('campaign-nm') || '{}') || {};
  } catch {
    // the name only
  }
  const lbl = document.getElementById('campLbl');
  if (lbl && info.nm) {
    lbl.innerHTML = iconSvg(info.ic || 'swords', 15); // the Map menu's first line
    lbl.dataset.camp = '1';
    lbl.classList.remove('none');
    lbl.append(' ' + String(info.nm).slice(0, 60));
    lbl.title = 'The campaign you are hosting';
    lbl.hidden = false;
  }
  const fin = document.getElementById('finishMapBtn');
  if (fin) (fin.hidden = false), (fin.onclick = () => camp().then((m) => m.finish()));
  provide({ mapGate: (name, go) => camp().then((m) => m.gate(name, go)).catch(() => go()) });
}

/** an ally NPC's token menu: Enemy on or off (kept on its character, for every map in this campaign). */
function enemyRow(t, menu) {
  const row = document.createElement('div');
  row.className = 'row dnTokRow';
  const b = document.createElement('button');
  b.className = 'sm' + (t.foe ? ' on' : '');
  b.textContent = t.foe ? 'Enemy ✓' : 'Mark as enemy';
  b.title = 'An enemy NPC counts as one of the enemies (the last enemy down gets the finisher)';
  b.onclick = () => dmNow((m) => {
    const c = m.charOf(t);
    if (!c) return;
    m.npcChar({ ...c, enemy: t.foe ? 0 : 1 }, c.id);
    t.foe = t.foe ? 0 : 1;
    b.textContent = t.foe ? 'Enemy ✓' : 'Mark as enemy';
    game.tokChanged();
  });
  row.append(b);
  menu.insertBefore(row, menu.lastElementChild);
}

export const plugin = {
  name: 'dnd',
  roles: ['dm', 'player'],
  loads: 'the DM part when the Rules button, a token menu, a stat card or a player’s character needs it; a player’s part once they have joined',
  start() {
    DN.role = net.RP ? 'player' : 'dm';
    if (DN.role === 'player') import('./join.js').then((m) => m.joinCard(DN)); // players only: the DM table never downloads it
    else {
      const b = document.getElementById('rulesBtn');
      if (b) b.onclick = () => dmNow((m) => m.togglePanel());
      houseControls();
      const cu = document.getElementById('customBtn'); // Game → Custom abilities
      if (cu) cu.onclick = () => import('./custom.js').then((m) => m.customPanel(DN));
      const np = document.getElementById('npcBtn'); // Game → Add NPC
      if (np) np.onclick = () => dmNow((dm) => import('./npc-add.js').then((m) => m.openNpc(dm)));
      provide({
        sessionSave: () => dmNow((m) => m.saveSession()), // Ctrl+S, the toolbar
        // the Creatures panel's On the board rows: Act as, and an NPC's sheet
        actAs: (id) => startDmPlay().then(() => import('./action-bar.js')).then((m) => m.actAs(id)),
        npcSheet: (t) => dmNow((m) => m.tokenSheet(t)),
      });
      const es = document.getElementById('endSessBtn');
      if (es) es.onclick = () => dmNow((m) => m.saveSession(true));
      campaignBar();
      let resume = false;
      try {
        resume = sessionStorage.getItem(RESUME_KEY) === '1';
        sessionStorage.removeItem(RESUME_KEY);
      } catch {
        // no note
      }
      if (resume) setTimeout(() => dmNow((m) => m.resumeSession()), 1200); // after the last map has reopened
      // the DM's characters need the DM part once remote play is on (turns, opportunity attacks, players' sheets)
      setInterval(() => {
        if (!dmPart && net.RS && net.RS.on && board.V.loaded) loadDm();
        if (!dmPlay && net.RS && net.RS.on && board.V.loaded) startDmPlay();
      }, 1500);
    }
  },
  hooks: {
    // rings and lines drawn over the map as page elements go with the camera, in the same frame as the map
    frameEnd: framed,
    // the custom abilities loaded into this game go in its saves and come back with them
    session: () => {
      if (DN.role !== 'dm') return {};
      const kept = dmPlayReady ? dmPlayReady.keep() : DN.kept;
      return { ...(DN.custom ? { custom: DN.custom } : {}), ...(kept ? { dnd: kept } : {}) };
    },
    open: (S) => {
      if (DN.role !== 'dm') return;
      DN.kept = (S && S.dnd) || null;
      if (DN.kept && dmReady) dmReady.setTurnBegun(DN.kept.turn);
      if (DN.kept && dmPlayReady) setTimeout(() => dmPlayReady.barBack(DN.kept) || dmPlayReady.putBack(DN.kept), 0); // once the tokens are there
      if (S && S.custom) import('./custom.js').then((m) => m.useCustom(S.custom, DN));
      // the tokens take their characters' play state again (the DM part loads when any token has one)
      if (library.campaign && library.campaign()) camp().then((m) => m.mapOpened()); // the campaign's map in progress
      if (dmReady) dmReady.mapOpened();
      else if (S && Array.isArray(S.tokens) && S.tokens.some((t) => t && t.ch)) loadDm();
    },
    key: (e, k) => {
      if (DN.role !== 'dm' || e.ctrlKey || e.metaKey || e.altKey || (k !== 'c' && k !== 'C')) return false;
      dmNow((m) => m.togglePanel());
      return true;
    },
    tokMenu: (t, menu) => {
      if (DN.role === 'dm' && dmPlayReady) dmPlayReady.tokMenu(t, menu);
      if (DN.role === 'dm' && t.npc && t.k === 'n' && t.ch) enemyRow(t, menu);
      if (DN.role !== 'dm' || t.k !== 'p') return;
      const row = document.createElement('div');
      row.className = 'row dnTokRow';
      const b = document.createElement('button');
      b.className = 'sm';
      b.textContent = t.ch ? 'Character sheet' : 'Character…';
      b.title = t.ch ? 'This character’s sheet: HP, stats, rolls, spells' : 'Link one of your saved characters to this token';
      b.onclick = () => dmNow((m) => m.tokenSheet(t));
      row.append(b);
      menu.insertBefore(row, menu.lastElementChild);
    },
    monCard: (C, m, t, pin) => {
      if (DN.role === 'dm') dmNow((d) => d.decorateCard(C, m, t, pin));
    },
    remoteUp: (p, d) => {
      if (DN.role === 'dm' && d.t === 'act') {
        startDmPlay().then((m) => m.fromPlayer(p, d));
        return true;
      }
      if (DN.role === 'dm' && d.t === 'coins') {
        import('./coin-pouch.js').then((m) => m.giftFrom(p, d));
        return true;
      }
      if (DN.role === 'dm' && d.t === 'cat') {
        import('./bar-add.js').then((m) => m.catFor(p)); // the + catalogue
        return true;
      }
      if (DN.role !== 'dm' || (d.t !== 'char' && d.t !== 'chset')) return false;
      dmNow((m) => m.fromPlayer(p, d));
      return true;
    },
    remoteWelcome: (send, p) => {
      if (DN.role === 'dm' && p && p.tok) dmNow((m) => m.welcome(p));
      if (DN.role === 'dm' && p && p.name && library.campaign && library.campaign()) camp().then((m) => m.joined(p.name)); // the journal
    },
    remoteClaim: (p, claim) => {
      if (DN.role !== 'dm' || !/^c:[a-z0-9-]{4,40}$/.test(claim)) return false;
      p.chClaim = claim.slice(2);
      dmNow((m) => m.claimed(p));
      return true;
    },
    remoteToken: (p, t) => {
      if (DN.role === 'dm') dmNow((m) => m.linkToken(p, t));
    },
    rosterMore: () => (DN.role === 'dm' && dmReady ? dmReady.roster() : null),
    tvPack: () => {
      if (DN.role === 'dm' && dmReady) dmReady.tick();
      return {};
    },
    // a player: the Sheet button and the character from the join card are handled here; the sheet itself (player.js)
    // is fetched when they open it or an opportunity attack prompt comes, so joining downloads none of it
    tvApply: () => {
      if (DN.role !== 'player') return;
      const { RPS } = net;
      if (!RPS || !RPS.joined || !RPS.tok) return;
      startPlay().then((m) => m.stateSeen());
      if (DN.pending && DN.sent !== RPS.tok) {
        DN.sent = RPS.tok;
        net.rpSend({ t: 'char', c: DN.pending });
        DN.pending = null;
      }
    },
    // the initiative pop-up's Roll button: the shared dice with the character's initiative bonus
    initBonus: () => (DN.role === 'player' && DN.sheet && DN.sheet.c ? { v: DN.sheet.c.init + (initMore(DN.sheet.c) || { v: 0 }).v } : null),
    rollInit: () => {
      if (DN.role !== 'player') return null;
      const c = DN.sheet && DN.sheet.c;
      const v = c ? c.init : 0;
      const t = game.tokById(net.RPS.tok);
      // what the character has going counts here too (Feral Instinct's advantage)
      return Promise.all([loadLive(), import('../../rules/effects.js')]).then(([live, fx]) => live.playerRoll({ dice: [20], ...(t ? { adv: fx.initEdge(t, c) } : {}), bonus: [...(v ? [{ v, k: 'Initiative' }] : []), ...(c && initMore(c) ? [initMore(c)] : [])], label: 'Initiative' }));
    },
    tvMessage: (m) => {
      if (DN.role === 'player' && ['save', 'saveEnd', 'prompt', 'contest', 'oa'].includes(m.t)) {
        startPlay().then((p) => p.message(m));
        return true;
      }
      if (DN.role === 'player' && m.t === 'coins') return void import('./coin-pouch.js').then((x) => x.gotCoins(m)), true;
      if (DN.role === 'player' && m.t === 'gift') return void import('./coin-pouch.js').then((x) => x.gotItem(m)), true; // Give item
      if (DN.role === 'player' && m.t === 'cat') return dispatchEvent(new CustomEvent('tm1:cat', { detail: m.list }));
      if (DN.role !== 'player' || m.t !== 'sheet') return false;
      DN.sheet = m;
      const b = document.querySelector('#hudBtns [data-p="sheet"]');
      if (b) b.classList.toggle('hot', !!m.c && !!m.st && m.st.hp <= 0);
      if (playerPart) loadPlayer().then((p) => p.message(m));
      return true;
    },
  },
  layers: {},
};
