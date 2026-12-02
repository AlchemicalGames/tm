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
import { loadLive } from '../play/index.js';

export const DN = {
  role: '', // 'dm' or 'player'
  pending: null, // a player: the character read on the join card, sent once they have joined
  sent: '', // a player: the join (token) it was sent for
  sheet: null, // a player: the latest 'sheet' message (kept until the sheet part is loaded)
  btn: null, // a player: the Sheet button on their toolbar
};
function sheetButton() {
  if (DN.btn) return;
  const bar = document.getElementById('rpBar');
  if (!bar) return;
  const b = document.createElement('button');
  b.id = 'dnSheetB';
  b.textContent = 'Sheet';
  b.title = 'Your character sheet: HP, stats, attacks, spells';
  b.onclick = () => loadPlayer().then((m) => m.toggle());
  bar.insertBefore(b, document.getElementById('rpSpellB') || bar.children[1] || null);
  DN.btn = b;
}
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
      // the DM's characters need the DM part once remote play is on (turns, opportunity attacks, players' sheets)
      setInterval(() => {
        if (!dmPart && TABLE.RS && TABLE.RS.on && TABLE.V.loaded) loadDm();
      }, 1500);
    }
  },
  hooks: {
    key: (e, k) => {
      if (DN.role !== 'dm' || e.ctrlKey || e.metaKey || e.altKey || (k !== 'c' && k !== 'C')) return false;
      dmNow((m) => m.togglePanel());
      return true;
    },
    tokMenu: (t, menu) => {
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
      if (DN.role !== 'dm' || (d.t !== 'char' && d.t !== 'chset')) return false;
      dmNow((m) => m.fromPlayer(p, d));
      return true;
    },
    remoteWelcome: (send, p) => {
      if (DN.role === 'dm' && p && p.tok) dmNow((m) => m.welcome(p));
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
      sheetButton();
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
      if (DN.role !== 'player' || (m.t !== 'sheet' && m.t !== 'oa')) return false;
      if (m.t === 'sheet') {
        DN.sheet = m;
        if (DN.btn) DN.btn.classList.toggle('hot', !!m.c && !!m.st && m.st.hp <= 0);
      }
      if (m.t === 'oa' || playerPart) loadPlayer().then((p) => p.message(m));
      return true;
    },
  },
  layers: {},
};
