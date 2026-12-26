// @ts-check
// A remote player's side of play: the Action bar for their character, the Sheet and Rules buttons' right-hand
// panels, saving-throw pop-ups, a small pulse when a condition lands on a token they can see, and the movement lock
// (a grappled, restrained… or prone character asks before moving: rules help, never enforce).
import { game, board, camera, net, ui } from '../table-api.js';
import { PL, hudPanel, dock, hudSettings, loadDiceLook } from '../play/index.js';
import { shrinkDicePic } from '../../ui/dice-pic.js';
import { setTheme, themeSwatches } from '../../ui/play-look.js';
import { startBar, savePrompt, saveEnd, prompt, oaPrompt, contestPrompt } from './action-bar.js';
import { addStyle } from './style.js';
import { SPEED_ZERO, exhaustedSpeed, exhaustionOf } from '../../rules/condition-rules.js';
import { setArmoury, setBookFeatures } from '../../rules/srd/load.js';
import { B, BAR } from './bar-state.js';
import { keepInTab } from './bar-kept.js';
import { bonusFor, sheetState } from '../../rules/character.js';
import { pulse } from './pulse.js';
import { sideWrap } from '../../ui/side-panel.js';

let DNs = null;
let rules = null;
const seen = new Map();

export function playerPlayStart(DN, loadPlayer) {
  settingsRows(); // Your dice and Theme colour in Settings (they were on the Sheet)
  DNs = DN;
  addStyle();
  const sheet = () => DN.sheet || null;
  // the rules rows for this character's spells and features come with their sheet (from the DM's
  // private rules data: never part of the app)
  let rx = null;
  let rxKey = null;
  // the Armoury entries for their own items join their slots (and their armour's numbers the AC), whether or not the
  // sheet has been opened
  let arSheet = null;
  let arKey = '';
  const useItems = () => {
    if (DN.sheet === arSheet) return;
    arSheet = DN.sheet;
    const key = arSheet && Array.isArray(arSheet.ar) ? JSON.stringify(arSheet.ar) : '';
    if (!key || key === arKey) return;
    arKey = key;
    const p = setArmoury(arSheet.ar);
    if (p) p.then(() => BAR.redraw && BAR.redraw()).catch((e) => console.error('items', e));
  };
  const rulesOf = () => {
    useItems();
    const list = DN.sheet && Array.isArray(DN.sheet.rx) ? DN.sheet.rx : null;
    if (list !== rxKey) {
      rxKey = list;
      rx = list ? new Map(list.filter((r) => r && typeof r.n === 'string').map((r) => [r.n.toLowerCase(), r])) : null;
      // their book features (feats, maneuvers, subclass features) act through the class reader
      const feats = (list || []).map((r) => r && r.slot).filter((s) => s && s.for === 'feature' && /^book\./.test(String(s.id)));
      const p = feats.length ? setBookFeatures({ slots: feats }) : null;
      if (p) p.then(() => BAR.redraw && BAR.redraw()).catch(() => {});
    }
    return rx;
  };
  B.role = 'player';
  PL.bonusFor = (/** @type {string} */ label) => (DN.sheet && DN.sheet.c ? bonusFor(DN.sheet.c, label) : null); // the group roll board fills in the sheet's own bonus
  keepInTab(); // an attack still waiting, damage still to roll: a refresh of the page keeps them
  startBar('player', { sheetOf: sheet, toDm: (m) => net.rpSend(m), rules: rulesOf });
  hudPanel('sheet', {
    open: () => loadPlayer().then((m) => m.toggle(true)),
    close: () => loadPlayer().then((m) => m.toggle(false)),
    isOpen: () => {
      const p = document.getElementById('dnSheetP');
      return !!(p && !p.hidden);
    },
  });
  hudPanel('rules', {
    open() {
      if (!rules) {
        rules = document.createElement('div');
        rules.id = 'hudRules';
        rules.className = 'hudPanel';
        rules.setAttribute('role', 'dialog');
        rules.setAttribute('aria-label', 'Game rules');
        rules.innerHTML = '<div class="dnRulesBody"></div>';
        rules.hidden = true;
        document.body.append(rules);
        // the one right-hand shell (header, ×; opening it closes any other right-hand menu)
        sideWrap(rules, { title: 'Game rules', icon: 'book', btns: () => [document.querySelector('#hudBtns [data-p="rules"]')] });
        import('./library.js').then((m) => m.libraryView(rules.querySelector('.dnRulesBody'), { player: true }));
      }
      rules.hidden = false;
    },
    close: () => rules && (rules.hidden = true),
    isOpen: () => !!(rules && !rules.hidden),
  });
  lockMoves();
}

/** Messages from the DM table: a save to roll, or a save that's over. */
export function message(m) {
  if (m.t === 'save') savePrompt(m, () => DNs.sheet);
  if (m.t === 'saveEnd') saveEnd(m);
  if (m.t === 'prompt') prompt(m); // Riposte, Sentinel, Parry, Commander's Strike; Shield, Uncanny Dodge, Deflect Missiles, a shove's choice
  if (m.t === 'oa') oaPrompt(m); // an enemy is leaving their reach
  if (m.t === 'contest') contestPrompt(m); // grapple, shove, escape
}

/** The table's state arrived: a condition that just landed on a token we can see pulses. */
let picSent = '';
export function stateSeen() {
  // the dice picture picked on the join card goes to the DM table once
  const R = net.RPS;
  if (R && R.dpic && R.tok && picSent !== R.tok + R.dpic.length) {
    picSent = R.tok + R.dpic.length;
    net.rpSend({ t: 'dicepic', d: R.dpic });
  }
  for (const t of board.V.tokens) {
    const cur = t.cond || [];
    const was = seen.get(t.id);
    if (was) {
      const added = cur.find((c) => !was.includes(c) && c !== 'dead' && c !== 'bloodied');
      if (added && game.CONDMAP[added]) pulse(t, game.CONDMAP[added][3]);
    }
    seen.set(t.id, cur.slice());
  }
}

// a character whose speed is 0 (grappled, restrained…) or who is prone asks before it moves
let allowUntil = 0;
function lockMoves() {
  const view = camera.view;
  view.addEventListener('pointerdown', (e) => {
    const RPS = net.RPS;
    if (!RPS || RPS.mode !== 'move' || e.button !== 0 || Date.now() < allowUntil) return;
    const t = game.tokAt(camera.toWorldPt(e));
    if (!t || t.id !== RPS.tok) return;
    const cond = t.cond || [];
    const stuck = cond.find((c) => SPEED_ZERO.includes(c)) || (exhaustionOf(t) >= 5 ? 'exhaustion' : '');
    const prone = cond.includes('prone');
    if (!stuck && !prone) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    ask(t, stuck, prone);
  }, true);
}
function ask(t, stuck, prone) {
  let el = document.getElementById('dnLock');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dnLock';
    el.className = 'dnSaveP';
    dock(el);
  }
  dock(el);
  const sh = DNs.sheet && DNs.sheet.c;
  const A = BAR.actor && BAR.actor();
  const spd = A ? A.spd : exhaustedSpeed(t, (sh && sh.speed) || t.spd || 30);
  const name = stuck === 'exhaustion' ? 'Exhausted' : stuck ? game.CONDMAP[stuck][1] : 'Prone';
  el.innerHTML = stuck
    ? `<h3>${name} — speed 0</h3><p>Your speed is 0 while you’re ${name.toLowerCase()}. Move anyway?</p><div class="row"><button type="button" class="primary" data-l="move">Move anyway</button><button type="button" data-l="no">Stay</button></div>`
    : `<h3>You’re prone</h3><p>Standing up costs half your speed (${Math.floor(spd / 2)} ft). Or crawl: every foot costs 2.</p><div class="row"><button type="button" class="primary" data-l="up">Get up</button><button type="button" data-l="move">Crawl / move anyway</button><button type="button" data-l="no">Cancel</button></div>`;
  el.style.top = 'calc((var(--hudTop,12px) + 120px) * var(--ui,1))';
  el.hidden = false;
  el.onclick = (e) => {
    const b = e.target.closest('[data-l]');
    if (!b) return;
    el.hidden = true;
    if (b.dataset.l === 'move') {
      allowUntil = Date.now() + 15000;
      ui.toast('Drag your token now.', true);
    }
    if (b.dataset.l === 'up') {
      net.rpSend({ t: 'act', k: 'cond', id: t.id, c: 'prone', on: 0 });
      if (DNs.sheet && DNs.sheet.st) {
        const s = sheetState(DNs.sheet.st.sh);
        s.ft = (s.ft || 0) + Math.floor(spd / 2);
        DNs.sheet.st.sh = s;
        net.rpSend({ t: 'chset', ch: { add: { ft: Math.floor(spd / 2) } } });
      }
      allowUntil = Date.now() + 15000;
    }
  };
}

/** Your dice and Theme colour at the end of the player's Settings sidebar (they were on the Sheet's Gear tab). */
let rowsOn = false;
export function settingsRows() {
  if (rowsOn) return;
  rowsOn = true;
  const R = () => net.RPS || {};
  const again = () => document.dispatchEvent(new Event('tm1:setredraw'));
  const me = () => game.tokById(R().tok) || {};
  let DL = null;
  loadDiceLook().then((m) => {
    DL = m;
    const css = document.createElement('style');
    css.textContent = m.DICE_LOOK_CSS;
    document.head.append(css);
    again();
  });
  hudSettings({
    // the dice colour and pattern as on the join card (a change here is the join card's pick too)
    html: () => (DL ? DL.diceHtml({ col: R().col || me().pc, pat: R().pat || me().pd || 'plain', pic: R().dpic || '', taken: R().taken || [] }) : '') +
      `<h4 class="sHead">Theme colour</h4><div class="thRow" role="radiogroup" aria-label="Theme colour">${themeSwatches(R().th || ((game.tokById(R().tok) || {}).lk || {}).th)}</div>`,
    click(e) {
      const th = e.target.closest('[data-th]');
      if (th) {
        const k = th.dataset.th;
        net.RPS.th = k;
        if (net.RPS.look) net.RPS.look.th = k;
        setTheme(k);
        net.rpSend({ t: 'look', th: k });
        for (const o of th.parentElement.children) o.classList.toggle('on', o === th), o.setAttribute('aria-checked', String(o === th));
        return true;
      }
      const d = DL && DL.diceClick(e);
      if (!d) return false;
      if (d.col || d.pat) {
        if (d.col) net.RPS.col = d.col;
        else net.RPS.pat = d.pat;
        net.rpSend(d.col ? { t: 'look', dc: d.col } : { t: 'look', dp: d.pat });
        again();
        return true;
      }
      if (d.pic === 'rm') {
        net.RPS.dpic = null;
        if (net.RPS.pat === 'pic') net.RPS.pat = 'plain';
        net.rpSend({ t: 'dicepic', d: null });
        again();
        return true;
      }
      const f = document.createElement('input');
      f.type = 'file';
      f.accept = 'image/*';
      f.onchange = async () => {
        const pic = await shrinkDicePic(f.files[0]);
        if (!pic) return ui.toast('That picture couldn’t be read.', true);
        net.RPS.dpic = pic;
        net.RPS.pat = 'pic';
        net.rpSend({ t: 'dicepic', d: pic });
        again();
      };
      f.click();
      return true;
    },
  });
}
