// @ts-check
// The Action bar, bottom-centre. LOCKED as tm1/mockups/actionbar-1.0.1-mockup.html — four tabs down the left
// (Action green circle, Bonus orange triangle, Reaction purple diamond, Traits grey star with a dot when something new
// was found on the sheet); used tabs grey out until the next turn or right-click → Refund (Traits never). On top: HP
// (temporary HP in blue), movement left, and AC from the gear that's equipped (red when lower than with everything on).
// Slots: grey buttons whose icon is coloured by kind, gold die badges on the ones that spend a superiority die, NEW on
// ones found on the sheet for the first time (until hovered). Traits are dashed chips to hover. On the right the
// Resources column, one row each and scrolling: spell slots (blue), class counters (gold), limited uses (red).
//
// the bar's height is the same as the dice bar's and the buttons' (item 1); a full orb spends one when clicked,
// an empty one gives one back (item 3); a slot that costs something shows that resource's orb in its corner, dimmed when
// it's all spent (item 9); the hover card shows every ability's targeting details (item 10) and says when the game has no
// mechanic for it yet (item 14). On the DM table the bar follows the creature the DM picks — a monster, an NPC or a
// player's character — with the same slots, orbs and flow as its owner (item 17); a monster's 4th tab is its Legendary
// actions. What a click does is bar-flow.js; contests, several targets, heals and smites are bar-more.js.
import { game, board, camera, net, ui, library } from '../table-api.js';
import { provide } from '../host.js';
import { mapScene } from '../../engine/scene/index.js';
import { PL, loadLive, hudPanel } from '../play/index.js';
import { characterSlots, attacksPerAction, resourcesOf, canPay, supDie, KINDS, TAB_NAMES } from '../../rules/actions.js';
import { slotsLeft, sheetState } from '../../rules/character.js';
import { sheetChange } from '../../rules/sheet-merge.js';
import { withScores } from '../../rules/scores.js';
import { acNow, coinsOf, coinTotalGp, unequippedWeapons } from '../../rules/gear.js';
import { inHand } from '../../rules/combat/opportunity.js';
import { allThrown } from '../../rules/thrown.js';
import { acMods, acWith, markCanMove, shapeAc, slowedDown } from '../../rules/effects.js';
import { norm } from '../../rules/features.js';
import { loadSpells, loadSlots, loadGear, needClasses, armouryIn } from '../../rules/srd/load.js';
import { FX } from '../../rules/blocks/fx.js';
import { againInfo } from '../../rules/blocks/choice.js';
import { dmgSay, stepAt } from '../../rules/targeting.js';
import { CELL } from '../../stamps/art/index.js';
import { cancelAim, aiming, aimSlot, AIM_CSS } from './aim.js';
import { ICONS } from './icons.js';
import { BAR_CSS } from './bar-style.js';
import { shortName, diceSummary } from './bar-words.js';
import { B, DM, BAR, ORD, stateOf, turnSeen } from './bar-state.js';
import { combat, moveLeft, speedNow } from './speed.js';
import { use, hideNext, onVerdict, cond } from './bar-flow.js';
import { deathRoll } from './reactions.js';
import { dragWarnStart } from './drag-warn.js';
import { fxRow } from './bar-fx.js';
import { granted, pickUp } from './bar-items.js';
import { itemsHTML, itemTip, traitsHTML, traitTip, clickItem, stepItem, commonHTML, clickCommon } from './bar-itab.js';
import { esc } from '../../ui/html.js';

export { setDmApi } from './bar-state.js';
// the + catalogue, slots added from it and the extra icons (bar-add.js), loaded at the first click or key
let more = null;
export const barMore = () => (more ||= import('./bar-add.js').then((m) => (m.start(BAR, B), m)));
const px = (t) => !!t && board.V.tpls.some((q) => q.own === t.id && q.pm > 0); // a movable effect of theirs
const added = (T, t, ax, c) => ((ax && ax.length) || px(t) ? (barMore(), B.add ? B.add(T, t, ax || [], c) : T) : T);
const SHAPE = {
  a: '<circle cx="8" cy="8" r="7" fill="var(--act)"/>',
  b: '<path d="M8 1.5 15 14.5H1z" fill="var(--bon)"/>',
  r: '<path d="M8 1 15 8 8 15 1 8z" fill="var(--rea)"/>',
  i: '<path d="M3 5.5h10l1 9H2z M5.5 5.5V4a2.5 2.5 0 015 0v1.5" fill="none" stroke="var(--itmT,var(--itm))" stroke-width="1.6"/>',
  s: '<path d="M1.5 2.5h13v8H8L4.5 14v-3.5h-3z" fill="var(--soc)"/>',
  l: '<path d="M8 1.2l2 4.4 4.7.5-3.5 3.2 1 4.7L8 11.6 3.8 14l1-4.7L1.3 6.1 6 5.6z" fill="var(--tra)"/>',
};
// Traits went back to the sheet; the 4th tab is Items, and a monster with legendary actions gets a 5th
const TAB_LABEL = { a: 'Action', b: 'Bonus', r: 'Reaction', i: 'Items', l: 'Legend.', s: 'Social' };
const TAB_TITLE = { i: 'Items: what you carry. A green circle is an action, an orange triangle a bonus action', l: 'Legendary actions: at the end of another creature’s turn', s: 'Social: talk, whisper, shout and emotes (Enter)' };
let social = null; // bar-social.js, once the Social tab has been opened
let socialP = null;
const loadSocial = () => (socialP ||= import('./bar-social.js').then((m) => m.prepare().then(() => m)).then((m) => ((social = m), (lastSig = ''), draw(), m)));
/** Open the Social tab with the cursor in its typing bar. */
function openSocial() {
  if (B.tab !== 's') pickTab('s');
  loadSocial().then((m) => m.typeNow());
}
function pickTab(k) {
  const was = B.tab;
  B.tab = k;
  lastSig = '';
  if (k === 's') loadSocial().then((m) => m.cameFrom(was));
  draw();
}
const OWN_TABS = new Set(['i', 'l', 's']); // tabs that aren't an action of this turn (no refund, kept between turns)

/**
 * Start the bar. role 'player': `sheetOf()` gives { c, st } (the player's character and its state), `toDm(msg)` goes to
 * the DM table. role 'dm': the bar follows the creature whose turn it is, or the one the DM picked.
 */
export function startBar(role, { sheetOf = null, toDm = null, rules = null } = {}) {
  if (B.el) return;
  B.role = role;
  B.sheetOf = sheetOf;
  B.toDm = toDm;
  B.rulesOf = rules; // the private rules rows (name → row), or null
  B.presets = library.SPELLS || [];
  provide({ moveLeft }); // the red part of a drag's path goes by the bar's own number
  Object.assign(BAR, { actor, actAs, draw, patch, spend, payInfo, resRows, redraw: () => { lastSig = ''; draw(); }, combat });
  const st = document.createElement('style');
  st.textContent = BAR_CSS + AIM_CSS;
  document.head.append(st);
  const el = document.createElement('div');
  el.id = 'dnBar';
  el.className = 'hudBar';
  el.hidden = true;
  el.innerHTML = `<div class="tabs" role="tablist">${['a', 'b', 'r', 'i', 'l', 's'].map((k) => `<button type="button" class="tab" role="tab" data-k="${k}" title="${TAB_TITLE[k] || TAB_NAMES[k] + ' (right-click to refund it)'}"${k === 'l' ? ' hidden' : ''}><svg viewBox="0 0 16 16">${SHAPE[k]}</svg><span>${TAB_LABEL[k]}</span><small class="cnt"></small></button>`).join('')}</div>
<div class="main"><div id="dnStat"></div><div class="aslots" id="dnSlots"></div></div>
<div id="dnRes"><div class="hd"><span><svg viewBox="0 0 24 24"><path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-3 5-3 8a6 6 0 0 0 6 6z"/></svg>Resources</span><button type="button" class="coinB" id="dnCoin" hidden></button></div><div class="ls" id="dnResL"></div></div>`;
  document.body.append(el);
  B.el = el;
  for (const id of ['dnTip', 'dnRefund', 'dnActAs']) {
    const d = document.createElement('div');
    d.id = id;
    d.hidden = true;
    document.body.append(d);
  }
  const tip = document.getElementById('dnTip');
  const menu = document.getElementById('dnRefund');
  el.addEventListener('click', onClick);
  el.addEventListener('contextmenu', onRight);
  // a redraw between press and release would replace the button under the mouse, and the click would be lost
  el.addEventListener('pointerdown', () => { pressed = true; });
  for (const k of ['pointerup', 'pointercancel', 'blur']) {
    addEventListener(k, (e) => {
      if (!pressed || (k === 'blur' && e.target !== window)) return; // the whole window, not a button losing focus
      pressed = false;
      setTimeout(draw, 0); // after the click
    }, true);
  }
  addEventListener('click', (e) => { // opening the Sheet (where the traits are now) puts the new-trait dot out
    const A = e.target.closest && e.target.closest('#hudBtns [data-p="sheet"]') && actor();
    if (A) (markSeen(A, (A.aslots.t || []).map((t) => t.n)), (lastSig = ''), draw());
  }, true);
  el.addEventListener('wheel', (e) => { // a row at a time
    if (!e.target.closest('#dnSlots .own') || Math.abs(e.deltaY) < 1) return;
    e.preventDefault();
    scrollRows(Math.sign(e.deltaY));
  }, { passive: false });
  el.addEventListener('mouseover', (e) => showTip(e.target.closest('.aslot, .chip, .rr')));
  el.addEventListener('mouseout', (e) => {
    if (e.target.closest('.aslot, .chip, .rr')) tip.hidden = true;
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    menu.hidden = true;
    if (b) refund(b.dataset.k);
  });
  document.getElementById('dnActAs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-as]');
    if (!b) return;
    if (b.dataset.as === 'x') actAs('');
    if (b.dataset.as === 'lv') goTo(actor());
    if (b.dataset.as === 'play') {
      if (B.playing.has(B.actAs)) B.playing.delete(B.actAs);
      else B.playing.add(B.actAs);
      lastSig = '';
      draw();
    }
  });
  addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#dnRefund')) menu.hidden = true;
  });
  addEventListener('tm1:verdict', (e) => onVerdict(e.detail));
  addEventListener('tm1:bartab', (e) => pickTab(e.detail)); // Esc in the typing bar
  addEventListener('keydown', (e) => { // Enter: say something. Not while it has another meaning (aiming, a button, a field)
    if (e.key !== 'Enter' || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el.hidden || aiming()) return;
    const on = /** @type {HTMLElement} */ (e.target);
    if (on !== document.body && on.id !== 'view') return;
    e.preventDefault();
    openSocial();
  });
  dragWarnStart();
  setInterval(tick, 400);
  tick();
}

/** the DM acts as this creature (its id), or as nobody ('') — the bar follows the turn again. */
/** `turn`: only for the reaction being answered: the bar goes back to whoever he was acting as at the next turn. */
export function actAs(id, turn = false) {
  if (!turn) B.actWas = null;
  else if (B.actWas === null && B.actAs !== id) B.actWas = B.actAs;
  B.actAs = id || '';
  hideNext();
  if (aiming()) cancelAim();
  B.tab = turn ? 'r' : B.tab === 's' ? 's' : 'a'; // talking: the next creature clicked talks
  lastSig = '';
  draw();
}

// ---- who the bar is for
const opts = () => ({ presets: B.presets, rules: B.rulesOf ? B.rulesOf() : null, aslots: B.aslots || null });
/** A player's character as the bar shows it: theirs on their page, or (item 17) on the DM table through its token. */
function pcActor(t, sheet, stIn, F) {
  const c = withScores(sheet, t, stIn && stIn.sh); // a belt of giant strength, a headband of intellect…
  const st = { hp: 0, hpMax: 0, thp: 0, ...(stIn || {}), sh: sheetState(stIn && stIn.sh) };
  const ac0 = c ? { ...acNow(c, st.sh, (t.cond || []).includes('marmor')), ...shapeAc(t) } : null; // Mage Armor; another shape's own
  const am = acMods(t, 0, ac0);
  const ac = ac0 ? { ...ac0, ac: acWith(ac0.ac, am), how: ac0.how + (am.why.length ? ' · ' + am.why.join(', ') : '') } : null;
  return { kind: 'pc', t, c, st, aslots: withGrants(t, st.sh, summoned(t, added(characterSlots(c, B.srd, { ...opts(), sh: st.sh }), t, st.sh.ax, c), c)), mine: !F.on || F.cur === t.id, fighting: F.on, ...spdOf(t, c, !!(ac && ac.slow)), ac, byDm: B.role === 'dm' };
}
const spdOf = (t, c, slow) => {
  const { ft, how } = speedNow(t, c, slow);
  return { spd: ft, spdHow: how };
};
/** The slots a lasting effect gives it (three breaths of fire), first on their tab. */
function withGrants(t, sh, T) {
  const more = granted(t, sh);
  if (!more.length) return T;
  const out = { ...T };
  for (const x of more) out[x.tab] = [x, ...(out[x.tab] || [])];
  return out;
}
/** A monster as the bar shows it. @returns {any} */
function monActor(t, F) {
  const m = t.mon && library.srd && library.srd.m[t.mon];
  const ms = stateOf(t);
  const acM = m ? parseInt(m.ac, 10) : null;
  const am = acMods(t);
  return { kind: 'mon', t, m, st: { hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0, sh: ms }, aslots: withGrants(t, ms, summoned(t, added({ t: [], l: [], ...(DM.monsterSlots ? DM.monsterSlots(m, B.srd, B.presets, B.aslots || null, opts().rules) : {}) }, t, t.ax))), mine: !F.on || F.cur === t.id || B.actAs === t.id, fighting: F.on, ...spdOf(t, null, false),
    ac: acM ? { ac: acWith(acM, am), how: 'Stat block' + (am.why.length ? ' · ' + am.why.join(', ') : '') } : null };
}
/* spells that leave something to do behind, as copies of the spell's own aslot at the slot it was cast with, costing no slot. A
   Spiritual Weapon on the map gives its caster a bonus-action attack (spell attack, 1d8 + modifier force, upcast). */
function summoned(t, aslots, c = null) {
  const all = [].concat(...Object.values(aslots).filter(Array.isArray));
  const find = (re) => all.find((x) => x.k === 'spell' && re.test(String(x.n)));
  const add = [];
  const sw = board.V.tokens.find((x) => x.sw === t.id);
  const swT = sw && find(/^spiritual weapon$/i);
  if (swT) add.push({ ...swT, id: 'sw-again', n: 'Spiritual Weapon: attack', m: 'Your spiritual weapon attacks (bonus action). Drag it up to 20 ft first.', tab: 'b', cost: null, lv: sw.swl || swT.lv, noCast: 1, aim: 'foe', rng: 25, swFrom: sw.id }); // from the weapon: 20 ft move, then 5 ft
  const out = { ...aslots, b: [...add, ...(aslots.b || [])] };
  // every other spell that can be used again while it lasts (its `again` block): a button beside the rest, costing no slot
  for (const [key, on] of Object.entries(t.agn || {})) {
    const T = all.find((x) => x.k === 'spell' && String(x.n).toLowerCase() === key && x.info && x.info.again);
    if (!T) continue;
    const G = T.info.again;
    const to = on.to ? game.tokById(on.to) : null; // whoever it was cast on
    if (on.to && (!to || (to.cond || []).includes('dead') || (G.while && !(to.cond || []).includes(G.while)))) continue;
    const px = G.theirs ? to : (board.V.tpls || []).find((q) => q.own === t.id && q.nm === T.n && q.lv === t.lv && q.pm !== undefined); // from the hand, the sword, the hound
    const many = (T.info.multi && T.info.multi.each && T.info.multi) || null; // as many attacks as its cast made (Blade of Disaster)
    const info = { ...againInfo(T.info, on.pk ?? -1), multi: many };
    if (info.area && info.area.n && on.n) info.area = { ...info.area, n: Math.min(info.area.n, on.n) }; // the last meteor
    const tab = G.when === 'bonus' ? 'b' : 'a';
    // a weapon in the caster's hand (Shadow Blade): a weapon like any other, its dice by the slot
    if (G.wpn) {
      if (B.aslots && B.aslots.weaponSlot) out.a = [{ ...B.aslots.weaponSlot({ id: 'again:' + key, name: T.n, icon: 'sword', does: T.m || '', hit: [{ ...G.wpn, ...(G.wpn.n ? { dice: stepAt(G.wpn.n, on.l || T.lv) + G.wpn.dice.replace(/^\d*/, '') } : {}) }] }, c, T.n), id: 'again:' + key, lbl: `${T.n}: ${G.say || 'attack'}`, mg: 1 }, ...(out.a || [])];
      continue;
    }
    const own = G.use ? { area: info.area, save: info.save, spellAtk: info.atk ? 1 : 0, dmgText: info.dmg ? dmgSay(info.dmg) : '' } : {};
    out[tab] = [{ ...T, id: 'again:' + key, lbl: `${T.n}: ${G.say || 'again'}`, m: `${to ? `${to.nm || 'Its target'}${T.m ? ' · ' : ''}` : ''}${T.m || ''}${on.n ? `${T.m ? ' · ' : ''}${on.n} left` : ''}`, tab, cost: null, lv: on.l || T.lv, info, ...own, multi: many, again: 1, meta: 'none',
      ...(G.when === 'free' ? { free: 1 } : {}), aim: G.dash || G.same ? '' : G.aim || (T.aim === 'area' ? 'area' : 'foe'), ...(G.same ? { to: on.to } : {}), ...(px ? { rng: G.rng || (px.pm || 0) + 5, pxFrom: { id: px.id, x: px.x, y: px.y } } : { rng: G.rng || T.rng || T.info.rng || (G.aim === 'ally' && T.area ? T.area.ft : 5) }) }, ...(out[tab] || [])];
  }
  // what a companion of theirs does on their word (a cannon, a steel defender): from where it stands, while there is one
  for (const k of ['a', 'b', 'r']) if ((out[k] || []).some((x) => x.by)) out[k] = out[k].flatMap((x) => {
    if (!x.by) return [x];
    const pal = board.V.tokens.find((o) => o.pal === `${t.id}|${x.by}` && o.lv === t.lv && !(o.cond || []).includes('dead'));
    return pal ? [{ ...x, pxFrom: { id: pal.id, x: pal.x, y: pal.y } }] : [];
  });
  return out;
}
/** { kind: 'pc' | 'mon', t (token), c (character), st, m (SRD monster), slots, mine (their turn), ac } or null. */
function actor() {
  const { V } = board;
  if (!V.loaded) return null;
  const F = combat();
  if (B.role === 'player') {
    const t = game.tokById(net.RPS && net.RPS.tok);
    if (!t) return null;
    const sh = B.sheetOf();
    return pcActor(t, sh && sh.c, sh && sh.st, F);
  }
  // the DM: the creature he picked; else the one whose turn it is (a player's character he plays for them included)
  let t = B.actAs && game.tokById(B.actAs);
  if (B.actAs && !t) B.actAs = '';
  if (!t && F.on) {
    const cur = game.tokById(F.cur);
    if (cur && (cur.k !== 'p' || B.playing.has(cur.id))) t = cur;
  }
  if (!t) return null;
  if (t.k === 'p' || t.npc) { // an NPC from Add NPC plays like a character
    const c = DM.charOf ? DM.charOf(t) : null;
    if (!c) return null;
    return pcActor(t, c, { hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0, sh: t.sh }, F);
  }
  return monActor(t, F);
}
const used = (A, k) => !!(A && A.fighting && !OWN_TABS.has(k) && A.st.sh[k]);
// a creature that can't act (the bar dims and says why; a click still works)
const OUT = ['paralyzed', 'stunned', 'unconscious', 'incapacitated', 'petrified'];
function outOf(A) {
  const c = A && (A.t.cond || []).find((x) => OUT.includes(x));
  return c ? `${A.t.nm || 'They'} ${c === 'unconscious' ? 'is unconscious' : 'is ' + c}: no actions or reactions` : '';
}
function askWhy(A, t) {
  if (outOf(A)) return outOf(A); // no legendary actions (or items) either
  if (t.k === 'spell' && t.verbal && !t.again && (A.t.cond || []).includes('silenced')) return `${A.t.nm || 'They'} can’t speak in the silence, and ${t.n} needs words`;
  if (t.atk && B.tab === 'a' && A.fighting && used(A, 'a') && !t.chainAtk) {
    const per = A.kind === 'pc' ? attacksPerAction(A.c) : 1;
    return `Your Attack action’s ${per > 1 ? per + ' attacks are' : 'attack is'} used`;
  }
  return '';
}
const legendary = (A) => A && A.kind === 'mon' && A.aslots.l && A.aslots.l.length;
const tabList = (A, k) => (k === 'i' ? [] : withMove(A, (A.aslots[k] || []).filter((t) => (B.house.shove || t.id !== 'shove-b') && !(t.itemId && ((A.st && A.st.sh && A.st.sh.qn) || {})[t.itemId] === 0)))); // K1: the DM's Shove rule; an item at 0 is gone
// Move Hunter's Mark / Hex (no slot) beside the spell once the marked creature is down
// (draw() asks too: the marked creature can fall without anything of the caster's own changing)
const MOVES = [['marked', "Hunter's Mark"], ['hexed', 'Hex']];
const withMove = (A, L) => L.flatMap((t) => { const b = t.k === 'spell' && (/^hunter's mark$/i.test(t.n) ? 'marked' : /^hex$/i.test(t.n) ? 'hexed' : ''); return b && markCanMove(A.t, board.V.tokens, b, t.n) ? [t, { ...t, id: 'mv-' + b, lbl: 'Move ' + t.n, cost: null, info: { ...(t.info || {}), up: null } }] : [t]; });

// ---- NEW tags: what this player has hovered, per character, on this device
function seenSet(A) {
  const key = A && A.c ? 'tm1:seen:' + (A.c.id || norm(A.c.nm)) : '';
  if (key !== B.seenKey) {
    B.seenKey = key;
    try {
      B.seen = new Set(key ? JSON.parse(localStorage.getItem(key) || '[]') : []);
    } catch {
      B.seen = new Set();
    }
  }
  return B.seen || new Set();
}
function markSeen(A, names) {
  const s = seenSet(A);
  let changed = false;
  for (const n of names) if (!s.has(n)) {
    s.add(n);
    changed = true;
  }
  if (!changed) return;
  try {
    localStorage.setItem(B.seenKey, JSON.stringify([...s].slice(-400)));
  } catch {
    // private browsing: the tags just come back next time
  }
  lastSig = '';
}
const isNew = (A, t) => A.kind === 'pc' && !A.byDm && t.fromSheet && !seenSet(A).has(t.n);

// ---- once in a while: turns, monsters' movement, redraws
let spellsAsked = false;
// the markers of the slots' lasting effects (Flying, Enlarged…) get a name on the token
const addConds = () => {
  for (const [m, e] of FX) if (!game.CONDMAP[m]) game.CONDMAP[m] = [m, e.n, e.n.slice(0, 2), '#9fe0c0'];
};
// the Armoury's entries join the slots a moment later: the bar shows at once and is drawn again then
const itemsIn = () => { const p = armouryIn(); if (p) p.then(() => { addConds(); lastSig = ''; draw(); }).catch(() => {}); };
let gearAsked = false;
function wantSpells(A) {
  // a character with no spells still gets its weapons' properties and its items (the small weapon and item files)
  if (!gearAsked && !spellsAsked && A && A.kind === 'pc' && A.c && !(A.c.spells && A.c.spells.length) && !B.aslots) {
    gearAsked = true;
    loadGear().then((set) => {
      if (!B.aslots) (B.aslots = set), addConds(), (lastSig = ''), draw();
      itemsIn();
    }).catch(() => {});
  }
  if (spellsAsked || !A || (A.kind === 'pc' && !(A.c && A.c.spells && A.c.spells.length))) return;
  spellsAsked = true;
  // the spells and their slots arrive together, so a spell never shows without its slot (an edited slot
  // changes the bar; the DM table also gets the monsters' slots)
  Promise.all([loadSpells(), loadSlots(B.role === 'dm').catch(() => null)]).then(([s, aslots]) => {
    B.srd = s;
    B.aslots = aslots;
    addConds();
    lastSig = '';
    draw();
    itemsIn();
  }).catch(() => {});
}
// the class files of every character this screen shows (a player: their own; the DM: each party member's)
function wantClasses(A) {
  const go = (c) => { const p = c && needClasses(c); if (p) p.then(() => { addConds(); lastSig = ''; draw(); }); }; // (their lasting effects get their names too)
  if (A && A.kind === 'pc') go(A.c);
  if (B.role === 'dm' && DM.charOf) for (const t of board.V.tokens) if (t.k === 'p') go(DM.charOf(t));
}
/**
 * A monster's turn starts on the DM table: its actions and movement come back, its spent uses stay, its recharges are
 * rolled. Once a turn, whoever sees it first: the move check (dm-oa.js), so that a quick move counts, or the bar.
 */
export function monTurn() {
  const F = combat();
  const key = F.on ? F.round + ':' + F.cur : 'out';
  if (B.role !== 'dm' || key === B.monKey || (key === 'out' && B.hold > Date.now())) return;
  B.monKey = key;
  const cur = F.on ? game.tokById(F.cur) : null;
  if (!cur || cur.k === 'p') return;
  const was = B.mon.get(cur.id);
  B.mon.set(cur.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, rs: was ? { ...was.rs, lg: 0 } : {} }); // legendary actions come back
  if (DM.turnStarted) DM.turnStarted(cur, B.mon.get(cur.id)); // Recharge 5–6 rolled at the start of its turn
}
function tick() {
  const on = document.body.classList.contains('hudOn');
  const A = on ? actor() : null;
  wantClasses(A);
  wantSpells(A || (B.role === 'dm' && on ? {} : null));
  const show = on && (B.role === 'player' ? !!A : true);
  B.el.hidden = !show;
  actAsLabel(show ? A : null);
  fxRow(show && A ? A.t : null, true, endIt); // the effect icons above the bar, and what they can end
  const F = combat();
  const turnKey = F.on ? F.round + ':' + F.cur : 'out';
  if (turnKey !== B.turnKey && !(turnKey === 'out' && B.hold > Date.now())) {
    B.turnKey = turnKey;
    B.queue = []; // what was left of a Multiattack ends with its turn
    const { CB } = game;
    turnSeen(F, CB && CB.started && CB.ord ? CB.ord.slice(0, CB.pos + 1).map((o) => o.id) : []);
    const cur = F.on ? game.tokById(F.cur) : null;
    monTurn();
    if (B.actWas !== null && !(B.next && B.next.dataset.stay)) { // a reaction he answered for somebody is over
      B.actAs = B.actWas;
      B.actWas = null;
    }
    if (B.actAs && !(cur && cur.id === B.actAs) && cur && B.playing.has(cur.id)) B.actAs = ''; // an away player's turn: the bar jumps to them
    if (!(B.next && B.next.dataset.stay) || (A && A.t && A.t.id === F.cur)) hideNext(); // a reaction being picked outlasts the turn it answers
    if (aiming()) cancelAim();
  }
  // the bar opens on Action when your turn starts and shows Reaction during other turns (locked: never otherwise);
  // chosen once the bar shows, so a turn that started before a player's sheet arrived still opens on Action
  if (show && B.tabKey !== turnKey) {
    B.tabKey = turnKey;
    const mine = A && A.t && A.t.id === F.cur;
    if (B.tab === 's' && social && social.halfSaid()) { /* a line is being typed: it stays */ }
    else if (!OWN_TABS.has(B.tab) || mine) B.tab = !F.on || mine ? 'a' : 'r';
  }
  // turns that pass while the HUD is hidden still start (recharges, actions back), then nothing to draw
  if (!show) {
    if (aiming()) cancelAim();
    return;
  }
  draw(A);
}
/** The buttons beside the effect icons: the creature lets its spell go ('conc'), or takes its own shape again ('shape'). */
function endIt(t, what) {
  if (B.role === 'player') B.toDm(what === 'conc' ? { t: 'act', k: 'cond', id: t.id, c: 'concentrating', on: 0 } : { t: 'act', k: 'unform' });
  else if (what === 'conc') DM.stopConc(t);
  else DM.changeBack(t);
}
/** The DM looks at the level a creature is on, with it in the middle. */
function goTo(A) {
  if (A) board.showLevel(A.t.lv).then(() => camera.centreOn(A.t));
}
// the name above the DM's bar: "Acting as: Vastemer" (the DM's screen only)
function actAsLabel(A) {
  const el = document.getElementById('dnActAs');
  const on = B.role === 'dm' && A && (B.actAs || A.t.k === 'p' || A.t.lv !== mapScene.cur);
  el.hidden = !on;
  if (!on) return;
  const html = `<span class="av" style="background:${esc(A.t.pc || (A.t.k === 'p' ? '#c99a4b' : '#cc3333'))}">${esc(String(A.t.nm || '?').slice(0, 2).toUpperCase())}</span><span>Acting as: <b>${esc(A.t.nm || 'Creature')}</b></span>` +
    (A.t.k === 'p' ? `<button type="button" data-as="play" class="${B.playing.has(A.t.id) ? 'on' : ''}" title="Their turns jump to you while their player is away">${B.playing.has(A.t.id) ? 'DM plays this character ✓' : 'DM plays this character'}</button>` : '') +
    (A.t.lv !== mapScene.cur ? '<button type="button" data-as="lv" title="Look at the level it is on; nobody else goes along">Go to its level</button>' : '') +
    (B.actAs ? '<button type="button" data-as="x" title="Back to the creature whose turn it is (Esc)">×</button>' : '');
  if (el.innerHTML !== html) el.innerHTML = html;
}

let lastSig = '';
let drawn = []; // the slots on the bar, as it was last drawn
let pressed = false; // a mouse button or finger is down on the bar
function draw(A = actor()) {
  if (!B.el || pressed) return;
  if (B.role === 'player' && B.sheetOf && B.sheetOf()?.hr) (B.house = B.sheetOf().hr), ui.showDeathSaves(B.house.ds === 1); // the DM's D&D rules (death saves shown?)
  const sig = JSON.stringify([B.tab, B.tab === 's' ? [PL.talkOff, board.V.tokens.map((t) => [t.id, t.nm, t.hide, t.lv, t.x, t.y])] : 0, A && A.t.id, A && A.st, A && A.fighting, A && A.mine, B.srd.length, A && A.c && A.c.at, A && A.t.cond, A && A.ac && A.ac.ac, B.house, A && A.t.insp, A && A.t.gx, B.armed && B.armed.id, B.role === 'player' && A && A.c ? A.c.spells.length : 0, B.actAs, [...B.playing], A && board.V.tokens.filter((o) => o.pal && o.pal.startsWith(A.t.id + '|')).map((o) => [o.pal, o.id, o.x, o.y, o.lv, (o.cond || []).includes('dead')]), A && MOVES.map(([b, n]) => markCanMove(A.t, board.V.tokens, b, n))]);
  if (sig === lastSig) return;
  lastSig = sig;
  // new traits on the sheet light a dot on the Sheet button (traits live on the sheet now)
  const traitsNew = A && A.kind === 'pc' && !A.byDm && (A.aslots.t || []).some((t) => t.fromSheet && !seenSet(A).has(t.n));
  const sheetB = document.querySelector('#hudBtns [data-p="sheet"]');
  if (sheetB) sheetB.classList.toggle('newDot', !!traitsNew);
  if (B.tab === 'l' && !legendary(A)) B.tab = 'i';
  for (const b of B.el.querySelectorAll('.tab')) {
    const k = b.dataset.k;
    if (k === 'l') b.hidden = !legendary(A);
    b.classList.toggle('on', k === B.tab);
    b.classList.toggle('used', used(A, k));
    b.setAttribute('aria-selected', String(k === B.tab));
  }
  B.el.classList.toggle('five', !!legendary(A));
  const stat = B.el.querySelector('#dnStat');
  const box = B.el.querySelector('#dnSlots');
  if (!A) {
    stat.innerHTML = '';
    box.className = 'aslots';
    const F = combat();
    const cur = F.on ? game.tokById(F.cur) : null;
    box.innerHTML = `<p class="wait">${cur ? esc(cur.nm || 'Someone') + '’s turn. ' : ''}Click a creature to act as it; a monster’s actions show here on its turn.</p>`;
    resources(null);
    return;
  }
  stat.innerHTML = statHTML(A);
  stat.classList.toggle('hasCls', !!stat.querySelector('.cls'));
  resources(A);
  if (B.tab === 's') { // bar-social.js
    if (social) social.drawSocial(box, A);
    else box.innerHTML = '', loadSocial();
    return;
  }
  // a downed character's bar is their death saves, not their slots
  if (A.kind === 'pc' && (A.st.hp || 0) <= 0 && A.st.hpMax > 0 && !(A.t.cond || []).includes('dead') && B.tab !== 'i') {
    const [s, f] = A.st.sh.ds || [0, 0];
    const marks = (n, c) => [0, 1, 2].map((i) => `<i class="ds${i < n ? ' ' + c : ''}"></i>`).join('');
    const hid = B.role === 'player' && B.house.ds !== 1; // only the DM sees the marks (Settings → Rules)
    box.className = 'aslots down';
    box.innerHTML = `<p class="wait"><b>Unconscious — ${s >= 3 ? 'stable' : 'death save'}</b>${hid ? '' : ` <span title="Successes">${marks(s, 'ok')}</span> <span title="Failures">${marks(f, 'no')}</span>`}${s >= 3 || f >= 3 ? '' : ' <button type="button" class="dsRoll primary" title="Roll a death save (d20: 10 or more succeeds)">Roll death save</button>'}</p>`;
    return;
  }
  const list = tabList(A, B.tab);
  drawn = list;
  const lg = B.tab === 'l'; // legendary actions: not on its own turn, not while it can't act
  const off = A.fighting && (lg ? A.mine : !A.mine && B.tab !== 'r');
  const out = outOf(A);
  if (B.tab === 'i') { // the Items tab (bar-itab.js)
    box.className = 'aslots split' + (off || out ? ' dim' : '');
    box.innerHTML = `<div class="own">${itemsHTML(A)}${plusHtml()}${traitsHTML(A)}</div>${commonHTML(A)}`; // the common items row
    return void rowsFit(box);
  }
  box.className = 'aslots' + (used(A, B.tab) || off || out ? ' dim' : '') + (off || out ? '' : ' freeOn');
  box.title = out; // why (a click still works: rules help, never enforce)
  const per = A.kind === 'pc' ? attacksPerAction(A.c) : 1;
  const unequipped = A.kind === 'pc' && A.c ? unequippedWeapons(A.c, A.st.sh) : new Set();
  const sup = A.kind === 'pc' && A.c ? supDie(A.c, A.st.sh.rs.sup || 0) : 0;
  const rows = resRows(A);
  // the actions everyone has (Dash, Dodge, Help…) are small icons on the bar's bottom row; the rest are slots
  const aslot = (t, i) => {
      const pay = canPay(t, payInfo(A));
      const icon = ICONS[t.ic] || ICONS[t.i] || ICONS.spell;
      const badge = (t.supDie || (t.cost && t.cost.sup)) && sup ? `<b class="c">d${sup}</b>` : ''; // locked: gold die badges only
      const orb = costOrb(t, rows, pay);
      const lying = t.k === 'atk' && A.kind === 'pc' && allThrown(A.c, A.st.sh, t.n);
      const cls = ['aslot', lying ? 'lying' : '', pay.ok ? '' : t.cost && t.cost.slot ? 'noslot' : 'cant', B.armed && B.armed.id === t.id ? 'aiming' : '', isNew(A, t) ? 'newf' : '', t.nomech ? 'nomech' : '', t.add ? 'ad' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}${STD.has(t.id) || FREE.has(t.id) ? ' std' : ''}" data-i="${i}" style="--kc:${KINDS[t.k].c}" aria-label="${esc(t.lbl || t.n)}"${lying ? ' title="Thrown: click to pick it up"' : ''}>${icon}<span>${esc(shortName(t.lbl || t.n))}</span>${badge}${orb}${t.nomech ? `<i class="mm" title="${t.nomech === 'tell' ? 'No game mechanic yet: tell the DM what you do' : 'No game mechanic yet: the DM handles it'}"></i>` : ''}${t.atk && A.st.sh.x && B.tab === 'a' && !used(A, 'a') && per > 1 ? `<b class="n">${A.st.sh.x}/${per}</b>` : ''}</button>`;
  };
  const own = [];
  const std = [];
  const free = [];
  // a weapon's attack shows only while the weapon is equipped (attacks with no item always show)
  list.forEach((t, i) => inHand(t, unequipped) && (STD.has(t.id) ? std : FREE.has(t.id) ? free : own).push(aslot(t, i)));
  const split = std.findIndex((h) => / k-int|--kc:#5cc970/.test(h));
  if (split > 0) std.splice(split, 0, '<i class="sdiv"></i>');
  box.className += ' split';
  box.innerHTML = `<div class="own">${off ? '<p class="note">On your turn</p>' : ''}${list.length ? '' : '<p class="note">Nothing here.</p>'}${own.join('')}${plusHtml()}</div>` +
    (std.length || free.length ? `<div class="std">${std.join('')}${free.length ? `<div class="free">${free.join('')}</div>` : ''}</div>` : '');
  rowsFit(box);
}
// two rows of slots show; more rows get an upright "1 more row" strip at their right, where it covers nothing; the wheel
// or the strip moves a row at a time.
// the bar keeps which row is on top itself (not read back from a smooth scroll still moving), a row is
// measured from the slots, and the pill is redrawn at once. The "1/2" on the tab is gone (the pill says it).
function rowsFit(box, smooth = false) {
  const own = box.querySelector('.own');
  box.querySelector('.moreRows')?.remove();
  box.classList.remove('hasMore');
  if (!own) return;
  const cs = getComputedStyle(own);
  const gap = parseFloat(cs.rowGap) || 0;
  const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const a = own.querySelector('.aslot');
  const step = (a ? a.offsetHeight : 40) + gap;
  const over = () => Math.max(0, Math.round((own.scrollHeight - pad + gap) / step) - Math.round((own.clientHeight - pad + gap) / step));
  box.classList.toggle('hasMore', over() > 0); // leaves room for the strip, which can take a slot off each row
  const more = over();
  if (!B.rowAt || B.rowAt.tab !== B.tab) B.rowAt = { tab: B.tab, n: 0 };
  const top = (B.rowAt.n = Math.min(B.rowAt.n, more));
  own.style.scrollBehavior = smooth ? '' : 'auto';
  own.scrollTop = top * step;
  own.dataset.top = String(top);
  const left = more - top;
  if (left > 0) box.insertAdjacentHTML('beforeend', `<button type="button" class="moreRows" title="Show the next row (the mouse wheel works too)"><span>▾ ${left} more row${left > 1 ? 's' : ''}</span></button>`);
  else if (more > 0) box.insertAdjacentHTML('beforeend', '<button type="button" class="moreRows up" title="Back to the first rows"><span>▴ to the top</span></button>');
}
function scrollRows(d) {
  const box = B.el.querySelector('#dnSlots');
  if (!box || !box.querySelector('.own')) return;
  if (!B.rowAt || B.rowAt.tab !== B.tab) B.rowAt = { tab: B.tab, n: 0 };
  B.rowAt.n = d === 0 ? 0 : Math.max(0, B.rowAt.n + d);
  rowsFit(box, true);
}
// each tab's + opens its own add menu
const PLUS_SAY = { a: 'Add actions', b: 'Add bonus actions', r: 'Add reactions', i: 'Add items', l: 'Add legendary actions' };
const plusHtml = () => `<button type="button" class="plus" title="${PLUS_SAY[B.tab] || 'Add'}" aria-label="${PLUS_SAY[B.tab] || 'Add'}">+</button>`;
// the actions everyone has, drawn small on the bottom row
const STD = new Set(['dash', 'disengage', 'dodge', 'grapple', 'shove', 'shove-b', 'escape', 'ready', 'help', 'hide', 'readied']);
// those that don't use the action: grey, on the right of that row, and as bright when the action is gone
const FREE = new Set(['cover', 'search', 'object']);
// item 9: the orb of what a slot costs, bottom-left: a blue one with the slot level for spells, the resource's own colour
// otherwise; dimmed when that resource is all spent. Cantrips and free attacks have none.
function costOrb(t, rows, pay) {
  if (!t.cost) return '';
  const k = Object.keys(t.cost)[0];
  if (k === 'slot') return `<i class="corb slot${pay.ok ? '' : ' e'}" title="${ORD[t.cost.slot] || ''}-level spell slot">${t.lv || t.cost.slot}</i>`;
  const r = rows.find((x) => x.key === k);
  if (!r) return '';
  return `<i class="corb ${r.cls || 'slot'}${r.left ? '' : ' e'}" title="${esc(r.n)}">${r.cls === '' && /^ms/.test(k) ? k.slice(2) : ''}</i>`;
}
const HEART = 'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z';
function statHTML(A) {
  const { hp, hpMax, thp } = A.st;
  const tot = Math.max(1, (hpMax || 1) + (thp || 0));
  const spd = A.spd * (1 + (A.st.sh.dsh || 0));
  const left = A.fighting ? Math.max(0, spd - (A.st.sh.ft || 0)) : A.spd;
  B.mv = { id: A.t.id, spd, left, on: A.fighting }; // the drag's preview (bar-move.js)
  const who = B.role === 'dm' && A.kind === 'mon' ? `<span class="who">${esc(A.t.nm || 'Monster')}<small>${A.m ? `CR ${esc(A.m.cr)}` : ''}</small></span>` : '';
  const hpPart = hpMax > 0 && (A.kind === 'mon' || A.c) ? `<span class="g hp" title="Hit points${thp ? ' (temporary HP in blue)' : ''}"><svg class="hpI" viewBox="0 0 24 24"><path d="${HEART}"/></svg><span class="lb">HP</span><span class="tr"><i class="h" style="width:${(hp / tot) * 100}%"></i><i class="t" style="left:${(hp / tot) * 100}%;width:${((thp || 0) / tot) * 100}%"></i></span><b>${hp}/${hpMax}${thp ? ` <em>+${thp}</em>` : ''}</b></span><span class="split"></span>` : '';
  const mv = `<span class="g mv" title="Movement left this turn${A.spdHow ? ` (${esc(A.spdHow)})` : ''}${A.ac && A.ac.slow ? ' (heavy armour without the Strength: −10 ft)' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#e9c94a" stroke-width="1.8" stroke-linecap="round"><path d="M8 4c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM6 15h4l-1 5H7zM16 7c2 0 3 2 3 4s-1 4-3 4-3-2-3-4 1-4 3-4zM14 17h4l-1 4h-2z"/></svg><span class="tr"><i style="width:${Math.min(100, (left / Math.max(1, spd)) * 100)}%"></i><i class="g2"></i></span><b>${left} ft</b></span>`;
  const ac = A.ac ? `<span class="split"></span><span class="g ac" title="Armour Class${A.kind === 'pc' ? ' from what you have equipped (Sheet → Gear): ' + esc(A.ac.how) : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="#c9c3b2" stroke-width="1.8"><path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/></svg><span class="lb">AC</span><b class="${A.ac.lower ? 'low' : ''}">${A.ac.ac}</b></span>` : '';
  // prone — standing up costs half the creature's speed
  const up = (A.t.cond || []).includes('prone') ? `<button type="button" class="stand" title="Stand up: costs half your speed (${Math.floor(A.spd / 2)} ft)">Stand up (${Math.floor(A.spd / 2)} ft)</button>` : '';
  return who + hpPart + mv + up + ac + classPart(A);
}
// the class section (bar-class.js), loaded with the first character that has a class
let CLS = null;
function classPart(A) {
  if (A.kind !== 'pc' || !A.c || !A.c.cls) return '';
  if (CLS) return CLS.classHTML(A.c);
  import('./bar-class.js').then((m) => ((CLS = m), BAR.redraw())).catch(() => {});
  return '';
}

// ---- the Resources column: slots (blue), class counters (gold), limited uses (red); a monster's slots, recharges,
// an orb's colour says what it is: spells blue (slots, pact slots, once-a-day spells), Ki white, dice spent in
// combat red (Superiority…), everything else yellow (Second Wind, Action Surge, Rage, legendary actions…)
const orbOf = (r) => (r.slot || r.sp || r.free ? '' : r.id === 'ki' ? 'ki' : r.id === 'sup' || (r.dice && r.dice.length) ? 'rd' : 'g');
// X/Day uses and legendary actions
function resRows(A) {
  if (!A) return [];
  const rows = [];
  if (A.kind === 'mon') {
    for (const r of DM.monsterResources ? DM.monsterResources(A.m) : []) {
      const u = A.st.sh.rs[r.id] || 0;
      rows.push({ key: r.id, n: r.n, max: Math.max(r.max, r.max - u), left: Math.max(0, r.max - u), cls: orbOf(r), // (a hydra can grow more than it began with)
        why: r.id === 'heads' ? `${r.n}: one attack of its Multiattack for each` : r.rc ? `${r.n}: recharges on ${r.rc === 'rest' ? 'a rest' : `${r.rc}–6 at the start of its turn`}` : r.id === 'lg' ? 'Legendary actions: 3 a round, back at the start of its turn' : r.slot ? `Spell slots, level ${r.slot}` : `${r.n}: per day` });
    }
    return rows;
  }
  if (!A.c) return [];
  for (const s of slotsLeft(A.c, A.st.sh)) rows.push({ key: s.pact ? 'pact' : 'slot:' + s.lvl, n: (s.pact ? 'Pact ' : '') + ORD[s.lvl], max: s.n, left: s.n - s.used, cls: '', why: `${s.pact ? 'Pact magic' : 'Spell slots'}, level ${s.lvl}: back on a ${s.pact ? 'short' : 'long'} rest` });
  const res = resourcesOf(A.c);
  const RED = ['rage', 'sw', 'as', 'ws']; // the locked mockup's order: Rage, Second Wind, Action Surge…
  const order = (r) => (r.kind === 'rd' && RED.includes(r.id) ? RED.indexOf(r.id) : 9);
  for (const kind of ['g', 'rd']) for (const r of res.filter((x) => x.kind === kind).sort((a, b) => order(a) - order(b))) {
    const u = A.st.sh.rs[r.id] || 0;
    const die = r.id === 'sup' ? supDie(A.c, u) : 0;
    rows.push({ key: r.id, n: r.n, d: die ? 'd' + die : '', max: r.max, left: Math.max(0, r.max - u), cls: orbOf(r),
      why: `${r.n}${r.id === 'sup' && r.dice.length ? ` (${diceSummary(r.dice)})` : ''}: back on a ${r.per} rest${r.free ? ' (a free cast from a feat)' : ''}` });
  }
  // Inspiration, a gold star (the DM clicks an empty one to give it; a player only sees it while they have it)
  if (B.role === 'dm' || A.t.insp) rows.push({ key: 'insp', n: 'Inspiration', max: 1, left: A.t.insp ? 1 : 0, cls: 'st', star: 1,
    why: B.role === 'dm' ? 'Inspiration: click the star to give it or take it back' : 'Inspiration: click the star to spend it on your next d20 (advantage)' });
  return rows;
}
function resources(A) {
  const list = B.el.querySelector('#dnResL');
  // the coin pouch, also on the Items tab (characters only: monsters carry no purse here)
  const cb = B.el.querySelector('#dnCoin');
  cb.hidden = !A || A.kind !== 'pc';
  if (!cb.hidden) {
    const w = coinsOf(A.c, A.st && A.st.sh);
    const say = ['pp', 'gp', 'ep', 'sp', 'cp'].filter((k) => w[k]).map((k) => w[k] + ' ' + k).join(' ') || 'none';
    cb.title = `Coins: ${say}${say === 'none' ? '' : ` (≈ ${coinTotalGp(w)} gp)`}`;
    if (!cb.firstChild) cb.innerHTML = ICONS.coin;
  }
  const rows = resRows(A);
  // no 'N left' total by Resources; the pips show it
  if (!rows.length) {
    list.innerHTML = `<div class="none">${A && A.kind === 'mon' ? 'No slots or limited uses.' : 'No slots or counters.'}</div>`;
    return;
  }
  list.innerHTML = rows.map((r) => {
    const many = false; // orbs keep their size and wrap after 5
    const armed = r.star && B.role === 'player' && document.getElementById('plInsp')?.classList.contains('on');
    const orbs = r.star ? `<i class="orb star${r.left ? '' : ' e'}${armed ? ' armed' : ''}" data-r="insp">${STAR}</i>`
      : r.max >= 99 ? `<em title="Unlimited">∞</em><i class="orb ${r.cls}" data-r="${r.key}"></i>` // unlimited
      : r.max > 10 ?`<em>${r.left}/${r.max}</em><i class="orb ${r.cls}${r.left ? '' : ' e'}" data-r="${r.key}"></i>`
      : Array.from({ length: r.max }, (_, i) => `<i class="orb ${r.cls}${i < r.left ? '' : ' e'}" data-r="${r.key}"></i>`).join('');
    return `<div class="rr${many ? ' many' : ''}" data-r="${r.key}"><small title="${esc(r.n)}">${esc(r.n)}${r.d ? ` <b>${r.d}</b>` : ''}</small><span class="o">${orbs}</span></div>`;
  }).join('');
}
function payInfo(A) {
  if (A.kind === 'mon') {
    const max = {};
    for (const r of DM.monsterResources ? DM.monsterResources(A.m) : []) max[r.id] = r.max;
    return { slots: [], res: A.st.sh.rs, max };
  }
  if (!A.c) return {};
  const max = {};
  for (const r of resourcesOf(A.c)) max[r.id] = r.max;
  if (slotsLeft(A.c, A.st.sh).length) max.slot = 1;
  return { slots: slotsLeft(A.c, A.st.sh), res: A.st.sh.rs, max };
}

const NOMECH = { dm: 'No game mechanic yet — the DM handles this. Clicking it still uses it and tells everyone.', tell: 'Tell the DM what you’re doing. Clicking it uses it and tells everyone.' };
function showTip(el) {
  const tip = document.getElementById('dnTip');
  if (!el || aiming() || matchMedia('(hover: none)').matches) {
    tip.hidden = true;
    return;
  }
  const A = actor();
  if (!A) return;
  let html = '';
  if (el.classList.contains('rr')) {
    const r = resRows(A).find((x) => x.key === el.dataset.r);
    if (!r) return;
    html = `<h4>${esc(r.n)}${r.d ? ` (${r.d})` : ''}</h4><div class="m">${esc(r.why)}</div><div class="row"><span>Left</span><b>${r.max >= 99 ? 'Unlimited' : `${r.left} of ${r.max}`}</b></div><div class="ft">Click a full orb to spend one, an empty one to give one back.</div>`;
  } else if (el.dataset.it) html = itemTip(A, +el.dataset.it);
  else if (el.dataset.tr) html = traitTip(A, +el.dataset.tr);
  else {
    const t = tabList(A, B.tab)[+el.dataset.i];
    if (!t) return;
    if (t.fromSheet) {
      markSeen(A, [t.n]);
      el.classList.remove('newf');
    }
    if (el.classList.contains('chip')) {
      html = `<h4>${esc(t.n)}</h4><div class="m">Always on · ${esc(t.sub || 'trait')}</div>${t.m ? `<div>${esc(t.m)}</div>` : ''}${t.pdf && t.pdf !== t.n ? `<div class="pdf">${esc(clipText(t.pdf))}</div>` : ''}${t.fromSheet ? '<div class="src">From your sheet (Features &amp; Traits)</div>' : ''}`;
    } else {
      const pay = canPay(t, payInfo(A));
      const k = t.cost && Object.keys(t.cost)[0];
      const c = k && k !== 'slot' ? resRows(A).find((r) => r.key === k) : null;
      const aimTxt = t.aim === 'area' ? `place the ${t.area ? `${t.area.ft}-ft ${t.area.sh}` : 'area'}${t.area && t.area.from === 'self' ? ' from you' : ''}` : t.aim === 'ally' ? 'an ally (or yourself)' : t.aim === 'any' ? 'any creature' : t.aim === 'point' ? 'a spot' : 'a target';
      html = `<h4><i style="background:${KINDS[t.k].c}"></i>${esc(t.n)}</h4><div class="m">${KINDS[t.k].n}${t.m ? ' · ' + esc(t.m) : ''}</div>` +
        (t.r || []).map(([a, b]) => `<div class="row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('') +
        (t.cost && t.cost.slot ? `<div class="row"><span>Costs</span><b>a ${ORD[t.cost.slot]}-level slot or higher</b></div>` : '') +
        (c ? `<div class="row"><span>${esc(c.n)} left</span><b>${c.left} of ${c.max}</b></div>` : '') +
        (t.pdf ? `<div class="pdf">${esc(clipText(t.pdf))}</div>` : '') +
        (t.f ? `<div class="ft">${esc(t.f)}</div>` : '') + (t.aim ? `<div class="ft">Click, then pick ${aimTxt}${t.multi && t.multi.n > 1 ? ` (up to ${t.multi.n})` : ''} on the map.</div>` : '') +
        (t.nomech ? `<div class="ft nm">${NOMECH[t.nomech] || NOMECH.dm}</div>` : '') +
        (pay.ok ? '' : `<div class="ft bad">${esc(pay.why)} — click twice to do it anyway.</div>`) + (t.fromSheet ? '<div class="src">From your sheet (Features &amp; Traits)</div>' : '');
    }
  }
  tip.innerHTML = html;
  tip.hidden = false;
  const r = el.getBoundingClientRect();
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  tip.style.left = Math.max(8, Math.min(innerWidth - 290 * k, r.left - 100 * k)) / k + 'px';
  tip.style.bottom = (innerHeight - r.top + 10 * k) / k + 'px';
}
const clipText = (s) => (String(s).length > 420 ? String(s).slice(0, 420) + '…' : String(s));
// ---- clicks
function onClick(e) {
  const tab = e.target.closest('.tab');
  if (tab) {
    pickTab(tab.dataset.k); // a used tab stays grey: only right-click → Refund relights it
    return;
  }
  if (e.target.closest('#dnCoin')) return void import('./coin-pouch.js').then((m) => m.openPouch(actor())).catch(() => ui.toast('The coin pouch couldn’t open.', true));
  if (B.tab === 's' && social && social.clickSocial(e, () => { lastSig = ''; draw(); })) return;
  const mr = e.target.closest('.moreRows');
  if (mr) return void scrollRows(mr.classList.contains('up') ? 0 : 1);
  const it = e.target.closest('.aslot[data-it]');
  const qa = it && e.target.closest('[data-q]'); // ▲ ▼
  if (qa) return void stepItem(actor(), +it.dataset.it, +qa.dataset.q);
  if (it) return void clickItem(actor(), +it.dataset.it);
  const cm = e.target.closest('.cm[data-cm]');
  if (cm) return void clickCommon(actor(), cm.dataset.cm);
  if (e.target.closest('.plus')) return void barMore().then((m) => m.open(B.tab));
  const orb = e.target.closest('.orb');
  if (orb) return spendOrb(orb.dataset.r, orb.classList.contains('e') ? -1 : 1); // item 3: full spends, empty gives back
  if (e.target.closest('.chip')) return;
  if (e.target.closest('.dsRoll')) return void deathRoll(actor());
  if (e.target.closest('.stand')) {
    const A = actor();
    if (!A) return;
    cond(A, A.t, 'prone', 0);
    patch(A, (sh) => {
      sh.ft = (sh.ft || 0) + Math.floor(A.spd / 2);
    });
    return;
  }
  const el = e.target.closest('.aslot');
  if (!el) return;
  const A = actor();
  // the slot the button shows: since it was drawn, one before it may have come or gone (a spell ended)
  const want = drawn[+el.dataset.i];
  const now = A ? tabList(A, B.tab) : [];
  const same = (x) => !!x && !!want && x.id === want.id && x.n === want.n;
  const t = same(now[+el.dataset.i]) ? now[+el.dataset.i] : now.find(same);
  if (!t) return;
  const aimed = aimSlot(); // the slot being aimed, clicked again: back out
  if (aimed && aimed.n === t.n && (aimed.id || '') === (t.id || '')) return void cancelAim();
  document.getElementById('dnTip').hidden = true;
  if (pickUp(A, t)) return; // thrown, and lying about
  // asks first when the Attack action's attacks are used, or the creature can't act
  const why = askWhy(A, t);
  if (why && !PL.lab && B.warned !== 'w:' + t.id && B.warned !== t.id) {
    B.warned = 'w:' + t.id;
    ui.toast(`${why}. Click again to do it anyway.`, true);
    return;
  }
  const pay = canPay(t, payInfo(A));
  if (!pay.ok && !PL.lab && B.warned !== t.id && !(t.alt && altLeft(A, t))) {
    B.warned = t.id;
    ui.toast(`${pay.why}. Click again to do it anyway.`, true);
    return;
  }
  B.warned = '';
  if (aiming()) B.queue = []; // something else instead
  if (t.run) return void t.run(A, t, B.tab); // Move (a movable effect), bar-add.js
  use(A, t, B.tab);
}
function onRight(e) {
  const orb = e.target.closest('.orb');
  if (orb) {
    e.preventDefault();
    spendOrb(orb.dataset.r, -1);
    return;
  }
  const tab = e.target.closest('.tab');
  if (!tab || OWN_TABS.has(tab.dataset.k)) return;
  e.preventDefault();
  const A = actor();
  const k = tab.dataset.k;
  const menu = document.getElementById('dnRefund');
  menu.innerHTML = used(A, k) ? `<div data-k="${k}">Refund ${TAB_NAMES[k]}</div>` : `<div class="no">${TAB_NAMES[k]} not used yet</div>`;
  menu.hidden = false;
  const zk = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  menu.style.left = (e.clientX + 6) / zk + 'px';
  menu.style.top = (e.clientY - 44 * zk) / zk + 'px';
}
// an orb: spend one (1) or give one back (−1) — the player's own, the one the DM acts for, or a monster's
function spendOrb(key, d) {
  const A = actor();
  if (!A) return;
  if (key === 'insp') return inspOrb(A);
  const row = resRows(A).find((r) => r.key === key);
  if (!row || (d > 0 && !row.left) || (d < 0 && row.left >= row.max)) return;
  patch(A, (sh) => {
    if (key === 'pact') sh.ps = Math.max(0, (sh.ps || 0) + d);
    else if (key.startsWith('slot:')) {
      const L = +key.slice(5);
      sh.sl[L] = Math.max(0, (sh.sl[L] || 0) + d);
    } else sh.rs[key] = Math.max(0, (sh.rs[key] || 0) + d);
  });
}

const STAR = '<svg viewBox="0 0 16 16"><path d="M8 1.5l2 4.3 4.6.5-3.4 3.1.9 4.6L8 11.7 3.9 14l.9-4.6L1.4 6.3 6 5.8z" fill="currentColor"/></svg>';
function inspOrb(A) {
  if (B.role === 'dm') {
    A.t.insp = A.t.insp ? 0 : 1;
    game.tokChanged();
    ui.toast(`${A.t.nm || 'They'} ${A.t.insp ? 'gained' : 'lost'} inspiration.`);
  } else document.getElementById('plInsp')?.click(); // armed for the next d20 (the dice bar's Inspire does the same)
  lastSig = '';
  draw();
}
// ---- spending: a player's own sheet state goes to the DM table; the DM acting for a player changes the token there (and
// it goes to the player); a monster's stays here
function liveSheet(A) {
  const cur = B.role === 'dm' ? game.tokById(A.t.id) : (B.sheetOf() || {}).st;
  return (cur && cur.sh) || A.st.sh;
}
function patch(A, fn) {
  if (A.kind === 'mon') {
    fn(A.st.sh);
  } else {
    // from the state as it is now: this actor may be from before an earlier spend of the same click (or before a roll),
    // and its old counts would undo that spend
    const was = sheetState(liveSheet(A));
    const sh = sheetState(was);
    const given = fn(sh); // what it gives back whatever this page last heard: an older sheet still on its way can show an action unspent
    A.st.sh = sh;
    if (B.role === 'dm') {
      if (DM.applySheet) DM.applySheet(A.t, sh);
    } else {
      const cur = B.sheetOf();
      if (cur && cur.st) cur.st.sh = sh; // shown at once; the DM's answer follows
      B.toDm({ t: 'chset', ch: sheetChange(was, sh, { given: given instanceof Set ? [...given] : [], purse: coinsOf(A.c, null) }) });
    }
  }
  lastSig = '';
  draw();
}
const altLeft = (A, t) => A.kind === 'pc' && t.alt && Object.entries(t.alt).every(([k, n]) => (A.st.sh.rs[k] || 0) + n <= ((resourcesOf(A.c).find((r) => r.id === k) || {}).max || 0));
/** Spend what a slot costs and the action it uses. `slot`: the slot level picked (upcasting). */
function spend(A, t, tab, slot = 0) {
  patch(A, (sh) => {
    if (t.readied) sh.rd = '';
    if (A.kind === 'pc' && A.c) {
      // a free cast from a feat (Shadow Touched) goes first, then a slot
      const alt = t.alt && altLeft(A, t);
      if (alt) for (const k in t.alt) sh.rs[k] = (sh.rs[k] || 0) + t.alt[k];
      else if (t.cost && t.cost.slot) {
        const free = slotsLeft(A.c, sh).filter((s) => s.lvl >= Math.max(t.cost.slot, slot || 0) && s.used < s.n);
        if (free[0]) {
          if (free[0].pact) sh.ps = (sh.ps || 0) + 1;
          else sh.sl[free[0].lvl] = (sh.sl[free[0].lvl] || 0) + 1;
        }
      }
    }
    if (t.cost) for (const k in t.cost) if (k !== 'slot') sh.rs[k] = (sh.rs[k] || 0) + t.cost[k];
    if (!A.fighting) return;
    if (t.surge) { // before the free slots: Action Surge costs no action itself
      sh.a = 0; // Action Surge: one more action
      sh.x = 0;
      return new Set(['a', 'x']);
    }
    if (t.free) return;
    if (t.alsoB) sh.b = 1; // Commander's Strike: your bonus action too
    if (tab === 'l') return; // legendary actions use their own counter
    if (tab === 'a' && (t.atk || t.alsoB || t.chainAtk)) {
      sh.x = (sh.x || 0) + 1;
      const per = slowedDown(A.t) ? 1 : t.chainAtk ? t.chainAtk : A.kind === 'pc' ? attacksPerAction(A.c) : 1;
      if (sh.x >= per) {
        sh.a = 1;
        sh.x = 0;
        if (slowedDown(A.t)) sh.b = 1;
      }
      return;
    }
    sh[tab] = 1;
    if (slowedDown(A.t) && (tab === 'a' || tab === 'b')) sh.a = sh.b = 1; // an action or a bonus action, not both
  });
}
function refund(k) {
  const A = actor();
  if (!A) return;
  patch(A, (sh) => {
    sh[k] = 0;
    if (k === 'a') sh.x = 0;
  });
  ui.toast(`${TAB_NAMES[k]} refunded.`, true);
}

// the reactions offered at their moment and the save pop-ups live in reactions.js (they use the bar's own parts)
export { savePrompt, saveEnd, prompt, oaPrompt, reactAttack, contestPrompt } from './reactions.js';

export { hudPanel, loadLive };
export function selectTab(k) {
  B.tab = k;
  lastSig = '';
  draw();
}
