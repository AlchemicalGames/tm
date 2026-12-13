// The dnd plug-in (TM0.9): the SRD rules library and rule tooltips, roll buttons on monster stat cards with one-click
// damage, and player characters (a D&D Beyond PDF read in the player's browser, the in-app sheet, or a file; saved for
// the DM apart from maps and game saves) with the player's own sheet panel: HP, stats, rolls with their real bonuses,
// action/bonus/reaction, movement left, spells and slots, death saves, rests and opportunity attack prompts.
//
// Rules help, never enforce (tm1/feature-plan-after-0.7.md): every number can be changed by the DM, and by a player for
// their own character. Monster HP never reaches players.
//
// This file is always loaded and stays small. The DM table's part (dm.js), the rules library (library.js) and a
// player's part (player.js) are fetched when first needed; the join card's PDF reader (import.js) when a file is chosen.
import { TABLE } from '../table-api.js';
import { iconSvg } from '../../ui/icons.js';
import { loadLive } from '../play/index.js';

export const DN = {
  role: '', // 'dm' or 'player'
  pending: null, // a player: the character read on the join card, sent once they have joined
  sent: '', // a player: the join (token) it was sent for
  sheet: null, // a player: the latest 'sheet' message (kept until the sheet part is loaded)
  btn: null, // a player: unused since TM1.0 (the Sheet button is the screen layout's)
  custom: null, // TM1.9.0, the DM: the custom abilities loaded into this game (custom.js)
};
// TM1.0: the Sheet button is the screen layout's (play plug-in, bottom-right); its right-hand panel is the sheet. The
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
    m.dmPlayStart();
    dmPlayReady = m;
    return m;
  });
  return dmPlay;
}
/** TM1.0.5: the DM's play part once remote play has started it (tests and the console). */
export const dmPlayNow = () => dmPlay;
export { startDmPlay }; // TM1.11.0: the Lab's table starts it at once
let dmPart = null;
let dmReady = null;
let playerPart = null;
/** The DM table's part: characters, the sheet, monster card rolls, turns and opportunity attacks. */
export function loadDm() {
  dmPart ||= import('./dm.js').then((m) => {
    m.dmStart();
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
// TM1.17.0 (K1): Settings → Rules (the DM's D&D rules), kept in this browser; the DM part reads them (dm.js setHouse)
export const HOUSE_KEY = 'dnd-house';
/** TM1.18.0 (D4): the home page's Resume saved session leaves this one-time note for the DM table. */
export const RESUME_KEY = 'tm1:resume';
function houseControls() {
  const $ = (id) => document.getElementById(id);
  if (!$('hrPotion')) return;
  let h = {};
  try {
    h = JSON.parse(TABLE.prefs.getItem(HOUSE_KEY) || '{}') || {};
  } catch {
    /* the defaults */
  }
  $('hrPotion').value = ['a', 'b', 'f'].includes(h.potion) ? h.potion : 'b';
  $('hrShove').checked = h.shove !== 0;
  $('hrContest').checked = h.contest !== 0;
  $('hrDs').checked = h.ds === 1;
  $('hrAmmo').checked = h.ammo === 1;
  $('hrFin').checked = h.fin !== 0; // TM1.22.0 (E): Finisher Animations, on by default
  if ($('hrEndq')) $('hrEndq').checked = h.endq !== 0; // TM1.25.3: ask to end combat on the last kill, on by default
  const save = () => {
    const v = { potion: $('hrPotion').value, shove: $('hrShove').checked ? 1 : 0, contest: $('hrContest').checked ? 1 : 0, ds: $('hrDs').checked ? 1 : 0, ammo: $('hrAmmo').checked ? 1 : 0, fin: $('hrFin').checked ? 1 : 0, endq: !$('hrEndq') || $('hrEndq').checked ? 1 : 0 };
    TABLE.prefs.setItem(HOUSE_KEY, JSON.stringify(v));
    if (dmReady) dmReady.setHouse(v);
  };
  for (const id of ['hrPotion', 'hrShove', 'hrContest', 'hrDs', 'hrAmmo', 'hrFin', 'hrEndq']) $(id) && $(id).addEventListener('change', save);
}

// TM1.22.0 (A, C): the campaign being hosted: its icon and name in the top bar, Game → Finish map, and opening another
// map asks first (dnd/camp.js, with the DM part)
const camp = () => loadDm().then(() => import('./camp.js'));
function campaignBar() {
  if (!TABLE.campaign || !TABLE.campaign()) return;
  let info = {};
  try {
    info = JSON.parse(TABLE.prefs.getItem('campaign-nm') || '{}') || {};
  } catch {
    // the name only
  }
  const lbl = document.getElementById('campLbl');
  if (lbl && info.nm) {
    lbl.innerHTML = iconSvg(info.ic || 'swords', 15); // TM1.23.0 (C): the Map menu's first line
    lbl.dataset.camp = '1';
    lbl.classList.remove('none');
    lbl.append(' ' + String(info.nm).slice(0, 60));
    lbl.title = 'The campaign you are hosting';
    lbl.hidden = false;
  }
  const fin = document.getElementById('finishMapBtn');
  if (fin) (fin.hidden = false), (fin.onclick = () => camp().then((m) => m.finish()));
  TABLE.vs.mapGate = (name, go) => camp().then((m) => m.gate(name, go)).catch(() => go());
}

/** TM1.22.0 (D): an ally NPC's token menu: Enemy on or off (kept on its character, for every map in this campaign). */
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
    TABLE.tokChanged();
  });
  row.append(b);
  menu.insertBefore(row, menu.lastElementChild);
}

export const plugin = {
  name: 'dnd',
  roles: ['dm', 'player'],
  loads: 'the DM part when the Rules button, a token menu, a stat card or a player’s character needs it; a player’s part once they have joined',
  start() {
    DN.role = TABLE.RP ? 'player' : 'dm';
    if (DN.role === 'player') import('./join.js').then((m) => m.joinCard(DN)); // players only: the DM table never downloads it
    else {
      const b = document.getElementById('rulesBtn');
      if (b) b.onclick = () => dmNow((m) => m.togglePanel());
      houseControls();
      const cu = document.getElementById('customBtn'); // TM1.9.0: Game → Custom abilities
      if (cu) cu.onclick = () => import('./custom.js').then((m) => m.customPanel(DN));
      const np = document.getElementById('npcBtn'); // TM1.17.0 (D): Game → Add NPC
      if (np) np.onclick = () => dmNow((dm) => import('./npc-add.js').then((m) => m.openNpc(dm)));
      // TM1.18.0 (D): Save session (Ctrl+S, the toolbar), End session (save all), Resume saved session (home page)
      TABLE.vs.sessionSave = () => dmNow((m) => m.saveSession());
      // TM1.21.0 (G): the Creatures panel's On the board rows: Act as, and an NPC's sheet
      TABLE.vs.actAs = (id) => startDmPlay().then(() => import('./action-bar.js')).then((m) => m.actAs(id));
      TABLE.vs.npcSheet = (t) => dmNow((m) => m.tokenSheet(t));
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
        if (!dmPart && TABLE.RS && TABLE.RS.on && TABLE.V.loaded) loadDm();
        if (!dmPlay && TABLE.RS && TABLE.RS.on && TABLE.V.loaded) startDmPlay();
      }, 1500);
    }
  },
  hooks: {
    // TM1.9.0: the custom abilities loaded into this game go in its saves and come back with them
    session: () => (DN.role === 'dm' && DN.custom ? { custom: DN.custom } : {}),
    open: (S) => {
      if (DN.role !== 'dm') return;
      if (S && S.custom) import('./custom.js').then((m) => m.useCustom(S.custom, DN));
      // TM1.18.0 (A): the tokens take their characters' play state again (the DM part loads when any token has one)
      if (TABLE.campaign && TABLE.campaign()) camp().then((m) => m.mapOpened()); // TM1.22.0: the campaign's map in progress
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
      if (DN.role === 'dm' && t.npc && t.k === 'n' && t.ch) enemyRow(t, menu); // TM1.22.0 (D)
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
        import('./coin-pouch.js').then((m) => m.giftFrom(p, d)); // TM1.17.0
        return true;
      }
      if (DN.role === 'dm' && d.t === 'cat') {
        import('./bar-add.js').then((m) => m.catFor(p)); // TM1.9.0: the + catalogue
        return true;
      }
      if (DN.role !== 'dm' || (d.t !== 'char' && d.t !== 'chset')) return false;
      dmNow((m) => m.fromPlayer(p, d));
      return true;
    },
    remoteWelcome: (send, p) => {
      if (DN.role === 'dm' && p && p.tok) dmNow((m) => m.welcome(p));
      if (DN.role === 'dm' && p && p.name && TABLE.campaign && TABLE.campaign()) camp().then((m) => m.joined(p.name)); // TM1.22.0: the journal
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
      const { RPS } = TABLE;
      if (!RPS || !RPS.joined || !RPS.tok) return;
      startPlay().then((m) => m.stateSeen());
      if (DN.pending && DN.sent !== RPS.tok) {
        DN.sent = RPS.tok;
        TABLE.rpSend({ t: 'char', c: DN.pending });
        DN.pending = null;
      }
    },
    // TM0.9.1: the initiative pop-up's Roll button: the shared dice with the character's initiative bonus
    initBonus: () => (DN.role === 'player' && DN.sheet && DN.sheet.c ? { v: DN.sheet.c.init } : null),
    rollInit: () => {
      if (DN.role !== 'player') return null;
      const c = DN.sheet && DN.sheet.c;
      const v = c ? c.init : 0;
      return loadLive().then((live) => live.playerRoll({ dice: [20], bonus: v ? [{ v, k: 'Initiative' }] : [], label: 'Initiative' }));
    },
    tvMessage: (m) => {
      if (DN.role === 'player' && (m.t === 'save' || m.t === 'saveEnd' || m.t === 'prompt' || m.t === 'contest')) {
        startPlay().then((p) => p.message(m));
        return true;
      }
      if (DN.role === 'player' && m.t === 'coins') return void import('./coin-pouch.js').then((x) => x.gotCoins(m)), true;
      if (DN.role === 'player' && m.t === 'gift') return void import('./coin-pouch.js').then((x) => x.gotItem(m)), true; // TM1.20.0 (E): Give item
      if (DN.role === 'player' && m.t === 'cat') return dispatchEvent(new CustomEvent('tm1:cat', { detail: m.list })); // TM1.9.0
      if (DN.role !== 'player' || (m.t !== 'sheet' && m.t !== 'oa')) return false;
      if (m.t === 'sheet') {
        DN.sheet = m;
        const b = document.querySelector('#hudBtns [data-p="sheet"]');
        if (b) b.classList.toggle('hot', !!m.c && !!m.st && m.st.hp <= 0);
      }
      if (m.t === 'oa' || playerPart) loadPlayer().then((p) => p.message(m));
      return true;
    },
  },
  layers: {},
};
