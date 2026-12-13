// TM1.0, the DM table's side of play: the Action bar for monsters on their turn, what players do from theirs (spells,
// markers, healing), saving throws (the players' pop-ups, the monsters' rolls, pass/fail and damage for the DM only),
// concentration checks, conditions with durations on the game clock, Dodge until the next turn, and a small pulse and
// sound when a condition lands. Rules help, never enforce: everything here can be undone from the token menu.
import { TABLE } from '../table-api.js';
import { fxEnding, fxOf } from '../../rules/blocks/fx.js';
import { PL, loadLive, whoOf, hudPanel, fx, dock } from '../play/index.js';
import { ABILITY_NAMES, sheetState, classLevel } from '../../rules/character.js';
import { acNow } from '../../rules/gear.js';
import { DURATIONS, ACTION_SLOTS, resourcesOf } from '../../rules/actions.js';
import { CLS } from '../../rules/blocks/cls.js';
import { heal as healMath, noHealFrom, rollMods } from '../../rules/effects.js';
import { loadSpells } from '../../rules/srd/load.js';
import { CELL } from '../../stamps/art/index.js';
import { hooks, log, damage, setCharHp, sendSheet, charOf, tokenSheet, applySheet } from './dm.js';
import { startBar, setDmApi, actAs } from './action-bar.js';
import { B } from './bar-state.js';
import { monsterSlots, monsterResources } from '../../rules/monsters.js';
import { SP, actsStart, saveRolled, saveFx, ownFx, animOf, castFor, placeTpl, areaAction, healArea, push, turnUndead, contest, shoveDone, dragAnswer, setSrd, ACTS_CSS, openContests } from './dm-acts.js';
import { pulse } from './pulse.js';
import { multiattack, altButtons, msSlot, startSaveFor as saveFor, turnStarted } from './bar-mon.js'; // TM1.0.6: monsters' Multiattack, DM table only
import { ridersStart, onHit, onFail, flatHit, released, onTurn as ridersTurn, legendaryOffer } from './dm-riders.js'; // TM1.10.1 (S4)
import { spellsStart, repeatSave, onCast, AURAS, blocks, pxmv, used, onTurn as spellsTurn, onMoved as spellsMoved, tick as spellsTick } from './dm-spells.js';
import { verdictStart, healed, commander, addTo, reactedFrom, offerDeath, openPrompts } from './dm-verdict.js';
import { allIn, rowDamage, splitParts, magicResistant, legendary, spendLegendary } from './save-math.js';
void actAs;

const R = new Map(); // save rounds by id
let panel = null;
let nextDur = 0; // the duration the DM picked for new conditions (token menu)
const seen = new Map(); // token id -> its conditions last time (to notice new ones)
let lastTok = null; // the token whose menu the DM opened last (the Sheet button shows it)
let n = 0;
const sidOf = () => 's' + Date.now().toString(36).slice(-5) + (n++).toString(36);
const ABBR = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export { castFor }; // TM1.0.5: for tests and the console
export const blocksNow = () => import('./dm-blocks.js'); // TM1.9.0: for tests and the console
export const ridersNow = () => import('./dm-riders.js'); // TM1.10.1: for tests and the console
export function dmPlayStart() {
  const st = document.createElement('style');
  st.textContent = SAVES_CSS + ACTS_CSS;
  document.head.append(st);
  startBar('dm', { rules: () => TABLE.rulesMap || null });
  setDmApi({ fromPlayer, setCond, healTok, logUse, startSave, saveFx, announce, charOf, applySheet, castFor, placeTpl, areaAction, healArea, push, turnUndead, contest, commander, monsterSlots, monsterResources, multiattack, altButtons, msSlot, onHit, onFail, flatHit, saveFor, turnStarted }); // monsters' bars: the DM table only
  ridersStart({ setCond, push, damage, log });
  actsStart({ setCond, startSave, healTok, logUse, announce, concStart, concTag }, []);
  verdictStart({ setCond, owns: (sid) => R.has(sid) }); // TM1.0.1: the DM decides hits and damage (TM1.0.6: not the save panel’s)
  hooks.addTo.push(addTo);
  hooks.roll.push(onRoll);
  hooks.damage.push(onDamage);
  hooks.landed.push(relentless); // TM1.0.6
  hooks.turn.push(onTurn);
  hooks.welcome.push(resend); // TM1.0.6 (N11)
  // TM1.0.5 (item 17): the spells with lasting mechanics (dm-spells.js)
  spellsStart({ startSave, setCond, log, damage, placeTpl });
  Object.assign(SP, { onCast, AURAS, blocks, pxmv });
  hooks.moved.push(spellsMoved);
  setInterval(spellsTick, 1000);
  loadSpells().then((s) => setSrd(s)).catch(() => {});
  hudPanel('sheet', {
    open: () => openSheet(),
    close: () => {
      const p = TABLE.$('rulesPanel');
      if (p && !p.hidden) TABLE.$('rulesBtn').click();
      const c = document.querySelector('.monCard.pin, #monCard.pin');
      if (c) (TABLE.monCardHide ? TABLE.monCardHide(true) : c.remove()); // TM1.21.0 (H): the sheet sidebar puts it back
    },
    isOpen: () => false,
  });
  setInterval(tick, 1000);
}

/** The token whose menu the DM opened last (hook tokMenu): the Sheet button opens its sheet or stat card. */
export function tokMenu(t, menu) {
  lastTok = t.id;
  import('./give.js').then((g) => g.giveMenu(t, menu)).catch(() => {}); // TM1.20.0 (E): Give item…
  // TM1.0: how long a condition added now lasts (on the game clock; "until removed" by default)
  const row = document.createElement('div');
  row.className = 'row dnDurRow';
  row.innerHTML = `<label>New conditions last <select aria-label="How long new conditions last">${DURATIONS.map(([s, l]) => `<option value="${s}"${s === nextDur ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  row.querySelector('select').onchange = (e) => (nextDur = +e.target.value);
  const lbl = [...menu.querySelectorAll('.lbl')].find((x) => /Conditions/.test(x.textContent));
  if (lbl && lbl.nextSibling) menu.insertBefore(row, lbl.nextSibling.nextSibling);
  else menu.insertBefore(row, menu.lastElementChild);
  const cdu = t.cdu || {};
  const now = PL.clock ? PL.clock.s : 0;
  const left = Object.entries(cdu).filter(([c]) => (t.cond || []).includes(c)).map(([c, until]) => `${c}: ${Math.max(0, Math.ceil((until - now) / 6))} turns`);
  if (left.length) {
    const p = document.createElement('div');
    p.className = 'dnDurLeft';
    p.textContent = left.join(' · ');
    menu.insertBefore(p, row.nextSibling);
  }
}
function openSheet() {
  // TM1.0.2 (item 17): the creature the DM acts as, else the one whose token menu he opened last
  const t = (B.actAs && TABLE.tokById(B.actAs)) || (lastTok && TABLE.tokById(lastTok));
  if (!t) {
    TABLE.toast('Open a creature’s token menu first: Sheet shows its character sheet or stat card.', true);
    return;
  }
  if (t.k === 'p') return tokenSheet(t);
  if (TABLE.monCardShow) TABLE.monCardShow(t, innerWidth - 400, 120, true);
}

// ---- conditions
/** Add or remove a condition or marker on a token (an action, a spell, a save); `dur` seconds on the clock (0 = until
 *  removed). Logs it, and the token pulses on every screen that sees it. */
export function setCond(t, c, on, by, dur0 = 0) {
  const fe = fxOf(c); // TM1.12.0: a slot's lasting effect: its marker (Flying, Resistance (fire)…) and how long it lasts
  if (fe && !TABLE.CONDMAP[c]) TABLE.CONDMAP[c] = [c, fe.n + (c.includes('.') ? ` (${c.split('.')[1]})` : ''), fe.n.slice(0, 2), '#9fe0c0'];
  const dur = dur0 || (on && fe && fe.dur) || 0;
  if (!t || !TABLE.CONDMAP[c]) return;
  t.cond = t.cond || [];
  const has = t.cond.includes(c);
  if (on && !has) t.cond.push(c);
  if (!on && has) t.cond = t.cond.filter((x) => x !== c);
  if (on && (dur || c === 'raging')) {
    t.cdu = { ...(t.cdu || {}), [c]: (PL.clock ? PL.clock.s : 0) + (dur || 60) };
  } else if (!on && t.cdu) delete t.cdu[c];
  if (on !== has) {
    const name = TABLE.CONDMAP[c][1];
    log(t, [[t.nm || 'Someone', 1], [on ? ` is ${name.toLowerCase()}` : ` is no longer ${name.toLowerCase()}`], ...(by && by !== t ? [[' (' + (by.nm || '') + ')']] : [])], !TABLE.tokPlayers(t));
  }
  if (!on && has && t.cc && t.cc[c]) delete t.cc[c];
  if (!on && has && (c === 'grappled' || (c === 'restrained' && !t.gb))) released(t); // TM1.10.1 (S4): what the grapple held ends
  // TM1.0.6 (N2): concentration ends — so does the spell; and it ends when the caster can't keep it up
  if (c === 'concentrating' && !on && has) endConc(t);
  if (on && LOSES.includes(c) && t.cond.includes('concentrating')) setCond(t, 'concentrating', 0, null);
  TABLE.tokChanged();
}
// ---- TM1.0.6 (N2, N3): concentration. A concentration spell's effects (markers, failed-save conditions, its area, a
// Hold's repeat save) carry the cast's id; when the caster's concentration ends, they end with it. Casting a second
// concentration spell ends the first.
const LOSES = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
let ccN = 0;
const hiddenFrom = (t) => t.k !== 'p' && (!TABLE.tokPlayers(t) || !!t.hide);
export function concStart(me, sp) {
  if (me.ccId) {
    const old = me.ccSp;
    endConc(me, true);
    log(me, [[me.nm || 'Someone', 1], [old === sp ? ` moves ${sp}` : ` starts concentrating on ${sp}: ${old || 'the other spell'} ends`]], hiddenFrom(me)); // TM1.18.0 (G): Move Hunter's Mark / Hex
  }
  me.ccId = 'c' + Date.now().toString(36) + (ccN++).toString(36);
  me.ccSp = String(sp || 'a spell').slice(0, 40);
  setCond(me, 'concentrating', 1, null);
  return me.ccId;
}
/** Mark a condition on a creature as part of a concentration spell (cc: the cast's id). */
export function concTag(x, c, cc) {
  if (cc && x && c) x.cc = { ...(x.cc || {}), [c]: cc };
}
function endConc(t, quiet = false) {
  const id = t.ccId;
  if (!id) return;
  const sp = t.ccSp;
  delete t.ccId;
  delete t.ccSp;
  for (const x of TABLE.V.tokens) {
    for (const [c, cid] of Object.entries(x.cc || {})) {
      if (cid !== id) continue;
      delete x.cc[c];
      if (x.rsv && x.rsv.c === c) delete x.rsv;
      if (x.mkBy && x.mkBy[c] === t.id) delete x.mkBy[c];
      setCond(x, c, 0, null);
    }
  }
  const T = TABLE.V.tpls;
  for (let i = T.length - 1; i >= 0; i--) if (T[i].cc === id) T.splice(i, 1);
  if (!quiet) log(t, [[t.nm || 'Someone', 1], [` loses concentration: ${sp || 'the spell'} ends`]], hiddenFrom(t));
  TABLE.tokChanged();
}
/**
 * Healing (item 22): never above max HP (the real amount gained is what shows), temporary HP don't stack (the higher
 * stays: `kind` 'temp'), Aid raises max and current HP ('max'). Undead and constructs ignore Cure Wounds and Healing
 * Word (a warning to the DM). `rid`: the healing roll, so the "+N" waits for its dice on every screen (item 16).
 */
export function healTok(t, amount, by, { kind = 'heal', rid = '', spell = '' } = {}) {
  if (!t || !(amount > 0)) return;
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  const warn = noHealFrom(spell, m && m.t);
  if (warn) TABLE.toast(`${t.nm || 'It'}: ${warn}`, true);
  // Disciple of Life: +2 + the spell's level on healing spells
  const bc = by && charOf(by);
  if (kind === 'heal' && spell && bc && /disciple of life/i.test(bc.feats || '')) {
    const s = bc.spells.find((x) => x.n.toLowerCase() === spell.toLowerCase());
    if (s && s.lvl) amount += 2 + s.lvl;
  }
  let gained = amount;
  if (t.k === 'p' && t.ch) {
    const r = healMath({ hp: t.hp, hpMax: t.hpMax, thp: t.thp || 0 }, amount, kind);
    if (kind === 'max') t.hpMax = r.hpMax;
    setCharHp(t, r.hp, r.thp);
    gained = r.gained;
    sendSheet(t);
  } else {
    const r = healMath({ hp: t.hp, hpMax: t.hpMax || t.hp + amount, thp: t.thp || 0 }, amount, kind);
    if (kind === 'temp') t.thp = r.thp;
    else {
      if (kind === 'max') t.hpMax = r.hpMax;
      TABLE.tokSetHp(t, r.hp);
    }
    gained = r.gained;
  }
  const words = kind === 'temp' ? ` gained ${gained} temporary HP` : kind === 'max' ? ` gained ${gained} HP (and max HP)` : ` regained ${gained} HP`;
  log(t, [[t.nm || 'Someone', 1], [words], ...(by && by !== t ? [[' from ' + (by.nm || '')]] : [])], t.k !== 'p' && (!TABLE.tokPlayers(t) || !!t.hide));
  healed(t, gained, by, { rid, temp: kind === 'temp', fx: by && spell ? animOf(by, spell) : '' }); // TM1.0.2: everyone sees "+8" (green plusses, the heal sound) once the dice land
  TABLE.tokChanged();
}
export function logUse(t, what, tgt, ic = '') {
  const hidden = t.k !== 'p' && (!TABLE.tokPlayers(t) || !!t.hide); // the party is always seen by the party
  log(t, [[t.nm || 'Someone', 1], [' used '], [what], ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : [])], hidden);
  // TM1.10.1 (S6): an action's own animation ('@recipe' from its slot, or a plain action's by its icon)
  const rec = String(ic).startsWith('@') ? ic.slice(1) : /shield|uncanny/i.test(what) ? '' : ANN[ic];
  if (!hidden && rec) ownFx(t, [tgt || t], { use: rec });
  if (!hidden) announce(t, what, rec ? '@' : ic);
  used(t, what); // TM1.9.0: Wild Shape
}
// TM1.10.1 (S6): the plain actions' animations, by their icon (Shield and Uncanny Dodge share Dodge's icon)
const ANN = { dash: 'dash', dis: 'disengage', dodge: 'dodgeup', hide: 'hide', help: 'help', search: 'search', use: 'useobject', ready: 'ready' };
/** TM1.0.1 (A6): an action without a roll is announced on every remote screen and the DM's: "Riza — Dash". */
export function announce(t, what, ic = '') {
  const m = { t: 'ann', who: t.id, nm: String(t.nm || 'Someone').slice(0, 64), act: String(what).slice(0, 80), ...(ic ? { ic: String(ic).slice(0, 12) } : {}) };
  if (TABLE.RS && TABLE.RS.on) TABLE.tvSend({ t: 'ann', ...m });
  fx().then((f) => f.announce(m));
}

// ---- what a player did from their bar (hook remoteUp, 'act')
export function fromPlayer(p, d) {
  const me = p.tok && TABLE.tokById(p.tok);
  if (!me) return;
  const tgt = d.to ? TABLE.tokById(d.to) : null;
  if (d.k === 'cond') {
    const t = TABLE.tokById(d.id);
    if (!t || !TABLE.CONDMAP[d.c]) return;
    if (d.c === 'inspired' && d.on && d.n) t.bi = Math.max(4, Math.min(12, d.n)); // Bardic Inspiration's die
    if (d.c === 'goaded' && d.on && d.to) t.gd = d.to; // who goaded it (its attacks against others have disadvantage)
    if (d.c === 'empowered' && d.on && d.txt) t.ew = { n: d.txt, dice: Array(Math.max(1, Math.min(4, d.dc || 1))).fill([4, 6, 8, 10, 12].includes(d.n) ? d.n : 6), type: '' };
    setCond(t, d.c, !!d.on, me, d.c === 'inspired' ? 600 : d.c === 'helped' || d.c === 'disengaged' || d.c === 'dashing' ? 6 : Math.max(0, Math.min(86400, +d.du || 0))); // TM1.12.0: du — an item's own duration
    return;
  }
  if (d.k === 'heal') {
    const t = TABLE.tokById(d.id);
    const n = Math.max(0, Math.min(999, Math.round(d.n || 0)));
    if (d.tpl) return healArea(me, d.tpl, n, 6, d.sid || '', d.sp || '');
    if (t) healTok(t, n, me, { kind: d.c === 'temp' ? 'temp' : d.c === 'max' ? 'max' : 'heal', rid: d.sid || '', spell: d.sp || '' });
    return;
  }
  // TM1.0.2: a contest (grapple, shove, escape), a push or the shove's choice, Turn Undead
  if (d.k === 'contest') return contest(me, d);
  if (d.k === 'push') {
    if (!tgt) return;
    if (d.c === 'prone' || d.c === 'push') return shoveDone(me, tgt, d.c);
    return push(me, tgt, Math.max(1, Math.min(6, d.n || 1)));
  }
  if (d.k === 'turn') return turnUndead(me, d.dc || 0, String(d.sp || '')); // TM1.13.0: Turn the Unholy by its name
  if (d.k === 'letgo') return void dragAnswer(me, String(d.to || ''), !!d.n); // TM1.19.0 (A2): drag along or let go
  if (d.k === 'pxmv') return void pxmv(me, d); // TM1.9.0: a player moved their Flaming Sphere, Mage Hand…
  if (d.k === 'react') return reactedFrom(me, d); // TM1.0.6 (A6, C4): Shield / Uncanny Dodge / Deflect answered
  if (d.k === 'use') {
    logUse(me, String(d.txt || 'an action'), tgt, d.c || '');
    return;
  }
  // TM1.0.1: Commander's Strike — the ally gets "attack with your reaction"
  if (d.k === 'cmd') {
    if (tgt) commander(me, tgt);
    logUse(me, String(d.txt || 'Commander’s Strike'), tgt);
    return;
  }
  if (d.k === 'nosave') {
    const r = R.get(d.sid);
    const row = r && r.rows.find((x) => x.id === me.id);
    if (row && row.st === 'wait') {
      row.st = 'skip';
      draw();
    }
    return;
  }
  if (d.k === 'cast') castFor(me, { ...d, tgts: d.tgts || [] });
}
// ---- TM1.0.6 (N11, item 1.5): a player back on their screen gets the pop-ups still waiting for them again
function resend(p, t) {
  for (const r of R.values()) for (const row of r.rows) if (row.id === t.id && row.st === 'wait') TABLE.rsTo(p, { t: 'save', sid: r.sid, a: r.a, why: r.why });
  for (const m of openContests(t)) TABLE.rsTo(p, m);
  for (const m of openPrompts(t)) TABLE.rsTo(p, m);
}
// ---- saving throws
/**
 * A save for one or more creatures: players get a pop-up (Roll / Cancel), the DM rolls for monsters (secret by default).
 * The DC never reaches players; pass/fail shows only here. A condition lands on a fail (cond '-concentrating' ends one);
 * damage (a monster's rider, rolled now and secretly, or a spell's, rolled by its caster) goes on with Apply damage.
 */
export function startSave({ targets, a, dc, why, cond = '', dur = 0, dmg = null, half = false, from = '', sid = '', spellDmg = false, spec = null, push = null, own = 0, repeat = false, always = false, endOn = '', spell = false, type = '', at0 = '', up1 = false, cc = '', tpl = '', onFail = null, parts = null, also = null, endAlso = null }) {
  const id = sid || sidOf();
  const r = { sid: id, a, dc, why: String(why).slice(0, 70), cond, dur, half, from, rows: [], dmgTotal: null, spellDmg, spec, push, own, repeat, always, endOn, at: Date.now(),
    spell, at0, up1, cc, tpl, onFail, dparts: parts, also, endAlso, type: type || (spec && spec.type) || (dmg && dmg[0] && dmg[0].type) || '' }; // TM1.0.6: the damage type, and whether it's a spell (Magic Resistance)
  for (const tid of targets) {
    const t = TABLE.tokById(tid);
    if (!t) continue;
    const p = playerOf(t);
    r.rows.push({ id: t.id, st: p ? 'wait' : 'dm', total: null, nat: null });
    if (p) TABLE.rsTo(p, { t: 'save', sid: id, a, why: r.why });
  }
  if (!r.rows.length) return null;
  R.set(id, r);
  if (dmg && dmg.length) {
    // a monster's rider damage: rolled once, secretly, now
    const dice = dmg.flatMap((d) => d.dice);
    const bonus = dmg.reduce((s, d) => s + (d.bonus || 0), 0);
    loadLive().then((live) => {
      const roll = live.dm.dmRoll({ dice, bonus: bonus ? [{ v: bonus, k: dmg[0].type || 'damage' }] : [], label: `${r.why}: damage`.slice(0, 80), secret: true, sid: id, who: from || undefined });
      if (roll) {
        r.dmgTotal = roll.total;
        r.parts = splitParts(dmg, roll); // TM1.0.6 (C6): a bite's piercing and fire judged part by part
        if (allIn(r)) applyDamage(r); // TM1.0.6 (A1): a rider's damage lands once every save is in
        else r.pend = true;
      }
      draw();
    });
  }
  // TM1.11.0: the Lab's table rolls the saves (every one fails) and the damage, and lays it on, by itself
  if (TABLE.lab) {
    r.auto = true;
    setTimeout(() => rollFor(r), 300);
    setTimeout(() => r.dmgTotal === null && rollDamage(r), 1500); // unless the bar's Roll damage (rolled by itself) got there first
  }
  draw();
  return id;
}
const diceText = (d) => {
  const n = {};
  for (const x of d.dice) n[x] = (n[x] || 0) + 1;
  return Object.keys(n).map((k) => `${n[k]}d${k}`).join(' + ') + (d.bonus ? ` + ${d.bonus}` : '') + (d.type ? ' ' + d.type : '');
};
const playerOf = (t) => {
  if (!t || t.k !== 'p' || !TABLE.RS || !TABLE.RS.on) return null;
  for (const p of TABLE.RS.pl.values()) if (p.on && p.tok === t.id && !(TABLE.RS.away && TABLE.RS.away.has(t.id))) return p; // TM1.0.6: silent for 16 s = no screen
  return null;
};
function onRoll(roll) {
  const r = roll.sid && R.get(roll.sid);
  if (!r) return false;
  if (/damage/i.test(roll.label)) {
    r.dmgTotal = roll.total;
    if (r.dparts) r.parts = splitParts(r.dparts, roll); // TM1.10.1 (S2): Flame Strike's fire and radiant judged apart
    if (r.auto && allIn(r)) applyDamage(r); // TM1.0.5 (item 24): the panel's own Roll damage lays it on as it lands
    else if (r.auto) r.pend = true; // TM1.0.6 (A1): once every save is in
    draw();
    return true;
  }
  const row = r.rows.find((x) => x.id === roll.who.id) || (roll.who.id === 'dm' ? r.rows.find((x) => x.st === 'dm' && x.total === null) : null);
  if (!row) return true;
  row.total = TABLE.lab && r.dc ? Math.min(roll.total, r.dc - 1) : roll.total; // TM1.11.0: in the Lab every save fails
  row.nat = roll.keep >= 0 ? roll.res[roll.keep] : roll.res[roll.dice.indexOf(20)];
  row.st = 'done';
  if (r.dc) saveRolled(r.sid, row.id, row.total >= r.dc); // TM1.0.8: its animation can play; TM1.10.1 (S17): any save's
  // a failed save: the condition lands (or concentration ends) — the DM can undo it from the token menu
  const t = TABLE.tokById(row.id);
  if (t && r.dc && row.total < r.dc && r.cond) {
    if (r.cond.startsWith('-')) setCond(t, r.cond.slice(1), 0, null);
    else {
      for (const c of [r.cond, ...(r.also || [])]) {
        setCond(t, c, 1, TABLE.tokById(r.from), r.dur || 0);
        concTag(t, c, r.cc); // TM1.0.6 (N2): ends with the caster's concentration
      }
    }
  }
  // TM1.0.5 (item 17): Hold Person / Hold Monster — a failed save keeps a save for the end of each of its turns; the
  // repeat save that succeeds ends it
  if (t && r.dc && row.total < r.dc && r.onFail) r.onFail(t); // TM1.9.0: Polymorph, Command…
  // TM1.10.1 (S3): `repeat` may say when ({ when: 'end' | 'start' | 'dmg' | 'action', dmg }) and what a failed repeat does
  if (t && r.dc && r.repeat && row.total < r.dc && r.cond) t.rsv = { c: r.cond, ...(r.also ? { also: r.also } : {}), a: r.a, dc: r.dc, why: r.why, from: r.from, ...(typeof r.repeat === 'object' ? r.repeat : {}) };
  if (t && r.dc && r.endOn && row.total >= r.dc) {
    for (const c of [r.endOn, ...(r.endAlso || [])]) setCond(t, c, 0, null);
    delete t.rsv;
    log(t, [[t.nm || 'Someone', 1], [` shakes it off: no longer ${TABLE.CONDMAP[r.endOn] ? TABLE.CONDMAP[r.endOn][1].toLowerCase() : r.endOn}`]], !TABLE.tokPlayers(t));
  }
  // TM1.0.5 (item 24): Thunderwave's push on a failed save, away from the caster (it stops at walls)
  const by = r.push && TABLE.tokById(r.push.from);
  if (t && by && r.dc && row.total < r.dc && t.id !== by.id) push(by, t, r.push.sq);
  if (r.pend && allIn(r)) applyDamage(r); // TM1.0.6 (A1): the held damage lands with the last save
  // TM1.0.6: Relentless Rage — a success means 1 hit point instead of 0
  if (t && r.up1 && r.dc && row.total >= r.dc && (t.hp || 0) <= 0) {
    setCharHp(t, 1, t.thp || 0);
    t.cond = (t.cond || []).filter((c) => c !== 'unconscious');
    t.sh = { ...(t.sh || {}), ds: [0, 0] };
    TABLE.tokChanged();
    sendSheet(t);
    log(t, [[t.nm || 'Someone', 1], [' keeps going: Relentless Rage (1 HP)']]);
  }
  draw();
  return true;
}
function monsterSave(t, a) {
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  if (t.k === 'p') {
    const c = charOf(t);
    return c ? c.sv[a] || 0 : 0;
  }
  if (!m) return 0;
  const sv = new RegExp(ABBR[a].charAt(0) + ABBR[a].slice(1).toLowerCase() + '\\s*([+-]\\d+)', 'i').exec(m.sv || '');
  if (sv) return +sv[1];
  return Math.floor(((m.ab && m.ab[ORDER.indexOf(a)]) || 10) / 2) - 5;
}
async function rollFor(r) {
  const live = await loadLive();
  for (const row of r.rows) {
    if (row.st !== 'dm' || row.total !== null) continue;
    const t = TABLE.tokById(row.id);
    if (!t) continue;
    const v = monsterSave(t, r.a);
    // TM1.0.2 (item 13): Bless / Bane dice and advantage (Dodge, Haste, Rage on Strength) on its save too
    const mo = rollMods(t, 'save', r.a);
    const dice = [20, ...mo.dice.map((d) => d.n)];
    const neg = mo.dice.map((d, i) => (d.sign < 0 ? i + 1 : -1)).filter((i) => i > 0);
    if (r.spell && magicResistant(t)) mo.adv.push('Magic Resistance'); // TM1.0.6 (A5)
    const adv = mo.adv.length && !mo.dis.length ? 1 : mo.dis.length && !mo.adv.length ? -1 : 0;
    for (const d of mo.dice) if (d.use) setCond(t, d.use, 0, null); // TM1.0.5: Resistance is used up
    live.dm.dmRoll({ dice, ...(neg.length ? { neg } : {}), adv, bonus: v ? [{ v, k: 'Save' }] : [], label: `${ABILITY_NAMES[r.a]} save (${r.why})${mo.dice.length ? ' + ' + mo.dice.map((d) => d.k).join(', ') : ''}`.slice(0, 80), who: t.id, sid: r.sid, secret: true, ...(TABLE.lab && r.dc ? { under: r.dc } : {}) }); // TM1.0.6 (B1): the results are on the panel, no Show/Hide box
  }
}
// TM1.0.5 (item 24): the caster is a monster or NPC, or the DM cast it from his bar: roll the spell's damage from here
async function rollDamage(r) {
  if (!r.spec || r.dmgTotal !== null || r.rolling) return;
  r.rolling = true;
  r.auto = true;
  const live = await loadLive();
  const d = r.spec;
  const roll = live.dm.dmRoll({ dice: d.dice, bonus: d.bonus ? [{ v: d.bonus, k: d.type || 'damage' }] : [], label: `${r.why}: damage`.slice(0, 80), sid: r.sid, who: r.from || undefined });
  r.rolling = false;
  if (roll && r.dmgTotal === null) {
    r.dmgTotal = roll.total;
    if (r.dparts || d.parts) r.parts = splitParts(r.dparts || d.parts, roll);
    if (allIn(r)) applyDamage(r);
    else r.pend = true; // TM1.0.6 (A1): held until every save is in
  }
  draw();
}
const passedOf = (r, row) => !!row.lr || (r.dc ? row.total !== null && row.total >= r.dc : false);
function applyDamage(r) {
  if (!(r.dmgTotal > 0) || r.applied) return;
  // TM1.0.6 (A1): held until every row has a result, then full / half / none per row
  if (!allIn(r)) {
    r.pend = true;
    return draw();
  }
  r.pend = false;
  for (const row of r.rows) {
    const t = TABLE.tokById(row.id);
    if (!t || row.st === 'skip') continue;
    const D = rowDamage(r, t, passedOf(r, row)); // TM1.0.6: resistances, Evasion (TM1.0.5: Heat Metal lands anyway)
    row.got = D.n;
    if (D.n > 0) damage(t, D.n, { who: whoOf(r.from || 'dm'), label: r.why });
    if (r.at0 && D.n > 0 && (t.hp || 0) <= 0) for (const c of [].concat(r.at0)) setCond(t, c, 1, TABLE.tokById(r.from), r.dur || 3600); // TM1.10.1: a list (poisoned and paralyzed) // TM1.0.6 (C3)
  }
  r.applied = true;
  draw();
}
// TM1.0.6: Indomitable (fighter 9+) or Diamond Soul (monk 14+, 1 ki): a failed save is rolled again. TM1.13.0: from the
// class slots' reroll blocks, while a use (or ki) is left; rolling again spends it
const rerollOf = (t) => {
  const c = t && t.k === 'p' && charOf(t);
  if (!c || !CLS.read) return null;
  const sh = sheetState(t.sh);
  const pools = resourcesOf(c);
  return CLS.read.saveRerolls(c).find((x) => { const p = pools.find((r) => r.id === x.res); return p && (sh.rs[x.res] || 0) < p.max; }) || null;
};
const rerollWhy = (t) => {
  const x = rerollOf(t);
  return x ? (x.res === 'ki' ? `${x.n} (1 ki)` : x.n) : '';
};
function rerollRow(r, id) {
  const row = r.rows.find((x) => x.id === id);
  const t = TABLE.tokById(id);
  if (!row || !t || row.again) return;
  const why = rerollWhy(t);
  const x = rerollOf(t);
  if (x) {
    const sh = sheetState(t.sh);
    sh.rs[x.res] = (sh.rs[x.res] || 0) + 1;
    applySheet(t, sh);
  }
  row.again = true;
  if (r.cond && !r.cond.startsWith('-')) for (const c of [r.cond, ...(r.also || [])]) if ((t.cond || []).includes(c)) setCond(t, c, 0, null);
  if (r.repeat) delete t.rsv;
  const p = playerOf(t);
  row.total = null;
  row.nat = null;
  row.st = p ? 'wait' : 'dm';
  if (p) TABLE.rsTo(p, { t: 'save', sid: r.sid, a: r.a, why: `${r.why} (${why}: roll again)`.slice(0, 70) });
  log(t, [[t.nm || 'Someone', 1], [` uses ${why} to roll the save again`]], true);
  draw();
}
// a raging barbarian (11+) drops to 0: a Constitution save, DC 10 (+5 each time until a rest), for 1 HP instead
function relentless(t) {
  if (!t || t.k !== 'p' || (t.hp || 0) > 0 || !(t.cond || []).includes('raging')) return;
  const c = charOf(t);
  if (!c || classLevel(c, 'barbarian') < 11) return;
  const n = t.rrN || 0;
  t.rrN = n + 1;
  startSave({ targets: [t.id], a: 'con', dc: 10 + 5 * n, why: `${t.nm || 'Someone'}: Relentless Rage`, up1: true });
}
// TM1.0.6 (A5): Legendary Resistance — the DM turns a failed save into a success (the condition comes off again)
function useLegendary(r, id) {
  const row = r.rows.find((x) => x.id === id);
  const t = TABLE.tokById(id);
  if (!row || !t || row.lr || !spendLegendary(t)) return;
  row.lr = true;
  if (r.cond && !r.cond.startsWith('-')) for (const c of [r.cond, ...(r.also || [])]) setCond(t, c, 0, null);
  if (r.repeat) delete t.rsv;
  log(t, [[t.nm || 'Someone', 1], [' uses Legendary Resistance: the save succeeds']], true);
  draw();
}
function closeRound(sid) {
  const r = R.get(sid);
  if (!r) return;
  for (const row of r.rows) {
    const p = row.st === 'wait' && playerOf(TABLE.tokById(row.id));
    if (p) TABLE.rsTo(p, { t: 'saveEnd', sid });
  }
  R.delete(sid);
  // TM1.0.6 (C9): an instantaneous area (Fireball, a breath weapon) clears once its round is done; lasting zones stay
  const T = TABLE.V.tpls;
  const i = r.tpl ? T.findIndex((q) => q.id === r.tpl) : -1;
  if (i >= 0 && ![...R.values()].some((o) => o.tpl === r.tpl)) {
    T.splice(i, 1);
    TABLE.tokChanged();
  }
  draw();
}

// the DM's save panel: who rolled what, pass or fail (the DM's eyes only)
function draw() {
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'dnSaves';
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const r = R.get(b.dataset.sid);
      if (!r) return;
      if (b.dataset.do === 'roll') rollFor(r);
      if (b.dataset.do === 'rolldmg') rollDamage(r);
      if (b.dataset.do === 'dmg') applyDamage(r);
      if (b.dataset.do === 'close') closeRound(r.sid);
      if (b.dataset.do === 'lr') useLegendary(r, b.dataset.id);
      if (b.dataset.do === 'again') rerollRow(r, b.dataset.id);
    });
    dock(panel); // TM1.0.5 (item 22)
  }
  const list = [...R.values()].slice(-3);
  if (list.length && panel.dataset.n !== String(R.size)) dock(panel); // a new round: on top
  panel.dataset.n = String(R.size);
  panel.hidden = !list.length;
  panel.innerHTML = list.map((r) => {
    const rows = r.rows.map((row) => {
      const t = TABLE.tokById(row.id);
      const pass = r.dc && row.total !== null ? row.lr || row.total >= r.dc : null;
      // TM1.0.6: what the damage did to it (resists, immune, Evasion), and Legendary Resistance for a monster that failed
      const D = t && r.dmgTotal > 0 && row.st !== 'skip' ? rowDamage(r, t, pass === true) : null;
      const L = pass === false && t && t.k !== 'p' ? legendary(t) : null;
      const ag = pass === false && !row.again && rerollWhy(t) ? `<button data-do="again" data-sid="${r.sid}" data-id="${esc(row.id)}" title="${rerollWhy(t)}: roll the failed save again (the new roll counts)">Reroll (${rerollWhy(t).split(' (')[0]})</button>` : '';
      const lr = L && L.left ? `<button data-do="lr" data-sid="${r.sid}" data-id="${esc(row.id)}" title="Legendary Resistance: succeed instead (${L.left} of ${L.max} left today)">Succeed instead</button>` : '';
      const got = D && (row.total !== null || r.applied) ? `<span class="got" title="${esc(D.w)}">${row.got ?? D.n}${D.w ? ' · ' + esc(D.w) : ''}</span>` : '';
      return `<div class="sr"><span class="nm">${esc((t && t.nm) || 'Someone')}</span><span class="v">${row.st === 'skip' ? 'didn’t roll' : row.total === null ? (row.st === 'wait' ? 'rolling…' : 'yours to roll') : row.total}</span>${pass === null ? '' : `<span class="${pass ? 'ok' : 'no'}">${row.lr ? 'saved (legendary)' : pass ? 'saved' : 'failed'}</span>`}${got}${lr}${ag}</div>`;
    }).join('');
    const needDm = r.rows.some((x) => x.st === 'dm' && x.total === null);
    const own = r.spec && r.dmgTotal === null;
    const dmg = r.dmgTotal !== null ? `<div class="dm">Damage <b>${r.dmgTotal}</b>${r.half ? ' (half on a save)' : ''}${r.applied ? ' · applied' : r.pend ? ' · held until every save is in' : ''}</div>` : own ? `<div class="dm">Damage: ${diceText(r.spec)}${r.half ? ', half on a save' : ''}</div>` : r.spellDmg ? '<div class="dm">Waiting for the caster’s damage roll…</div>' : '';
    const ff = r.own ? `<div class="dm ff">Friendly fire: ${r.own === 1 ? 'one of its own side is' : r.own + ' of its own side are'} in it.</div>` : '';
    return `<div class="round"><h4>${esc(r.why)}</h4><div class="sub">${ABILITY_NAMES[r.a]} save${r.dc ? ` · DC ${r.dc}` : ''}${r.cond ? ` · on a fail: ${esc(r.cond.replace(/^-/, 'ends '))}` : ''}</div>${rows}${dmg}${ff}
<div class="row">${needDm ? `<button data-do="roll" data-sid="${r.sid}" class="primary">Roll for them</button>` : ''}${own ? `<button data-do="rolldmg" data-sid="${r.sid}" class="${needDm ? '' : 'primary'}">Roll damage</button>` : ''}${r.dmgTotal > 0 && !r.applied && !r.pend ? `<button data-do="dmg" data-sid="${r.sid}" class="primary">Apply damage</button>` : ''}<button data-do="close" data-sid="${r.sid}">Done</button></div></div>`;
  }).join('');
  // TM1.0.6 (A2, C2): a finished round closes itself a few seconds after its last result (unless the DM may still
  // spend a Legendary Resistance on it)
  for (const r of list) {
    const done = allIn(r) && !(r.spec && r.dmgTotal === null) && !(r.spellDmg && r.dmgTotal === null) && !(r.dmgTotal > 0 && !r.applied) && !panel.querySelector(`[data-do="lr"][data-sid="${r.sid}"]`);
    if (done && !r.shut) r.shut = setTimeout(() => closeRound(r.sid), 5000);
    if (!done && r.shut) r.shut = clearTimeout(r.shut);
  }
}

// concentration: damage to a concentrating creature → a Constitution save, DC 10 or half the damage
function onDamage(t, dmg) {
  if (dmg > 0 && t.rsv && t.rsv.when === 'dmg') repeatSave(t, 'damaged'); // TM1.10.1 (S3): Hideous Laughter, the Charms
  if (!(dmg > 0) || !(t.cond || []).includes('concentrating')) return;
  startSave({ targets: [t.id], a: 'con', dc: Math.max(concDC(), Math.floor(dmg / 2)), why: `${t.nm || 'Someone'}: concentration`, cond: '-concentrating' });
}
// TM1.12.0: the concentration save's lowest DC, from its slot (actions.slots.json)
const concDC = () => ((ACTION_SLOTS.find((s) => s.id === 'action.concentration') || {}).always || []).reduce((n, b) => (b.b === 'save' && b.dc) || n, 10);
// a creature's turn starts: its Dodge ends
function onTurn(t) {
  if (!t) return;
  // TM1.12.0: and any lasting effect that ends at the start of its next turn (blocks/fx.js)
  for (const c of new Set(['dodging', 'shielded', 'reckless', ...fxEnding('start of your next turn')])) if ((t.cond || []).includes(c)) setCond(t, c, 0, null);
  // Disengage and Feinting last until the end of the turn they were used in (TM1.12.0: and the effects that say so)
  for (const o of TABLE.V.tokens) if (o !== t) for (const c of new Set(['disengaged', 'dashing', 'feinting', ...fxEnding('end of your turn')])) if ((o.cond || []).includes(c)) setCond(o, c, 0, null);
  if (t.forced) delete t.forced;
  offerDeath(t); // TM1.0.6 (N1): a downed character's turn starts with a death save
  // TM1.0.5 (item 17): the one whose turn just ended repeats a Hold save; auras ask the new one for theirs
  const prev = lastTurn && lastTurn !== t.id ? TABLE.tokById(lastTurn) : null;
  lastTurn = t.id;
  spellsTurn(t, prev);
  ridersTurn(t, prev); // TM1.10.1 (S4): damage each turn from a monster's hit
  legendaryOffer(prev, B, actAs); // TM1.10.1 (S19)
}
let lastTurn = '';

// once a second: durations run out on the game clock; new conditions pulse with a sound
function tick() {
  const { V } = TABLE;
  if (!V.loaded) return;
  const now = PL.clock ? PL.clock.s : 0;
  let changed = false;
  // TM1.0.5 (item 17): Mage Armor ends when armour is put on
  for (const t of V.tokens) {
    if (!(t.cond || []).includes('marmor')) continue;
    const c = charOf(t);
    if (c && acNow(c, sheetState(t.sh)).armour) {
      setCond(t, 'marmor', 0, null);
      log(t, [[t.nm || 'Someone', 1], [' put armour on: Mage Armor ends']], !TABLE.tokPlayers(t));
    }
  }
  for (const t of V.tokens) {
    const was = seen.get(t.id) || [];
    const cur = t.cond || [];
    const added = cur.filter((c) => !was.includes(c) && c !== 'dead' && c !== 'bloodied');
    if (added.length && seen.has(t.id)) {
      if (nextDur) for (const c of added) if (!(t.cdu && t.cdu[c])) t.cdu = { ...(t.cdu || {}), [c]: now + nextDur };
      pulse(t, TABLE.CONDMAP[added[0]] ? TABLE.CONDMAP[added[0]][3] : '#f3dcab');
    }
    for (const c of Object.keys(t.cdu || {})) {
      if (!cur.includes(c)) delete t.cdu[c];
      else if (now >= t.cdu[c]) {
        delete t.cdu[c];
        t.cond = t.cond.filter((x) => x !== c);
        log(t, [[t.nm || 'Someone', 1], [` is no longer ${TABLE.CONDMAP[c] ? TABLE.CONDMAP[c][1].toLowerCase() : c}`], [' (time ran out)']], !TABLE.tokPlayers(t));
        changed = true;
      }
    }
    // TM1.0.6 (N2): concentration gone another way (its time ran out, the DM's token menu, a monster at 0 HP)
    if (t.ccId && t.k !== 'p' && t.hpMax > 0 && t.hp <= 0 && (t.cond || []).includes('concentrating')) setCond(t, 'concentrating', 0, null);
    if (t.ccId && !(t.cond || []).includes('concentrating')) endConc(t);
    seen.set(t.id, (t.cond || []).slice());
  }
  if (changed) TABLE.tokChanged();
  // TM1.0.6 (A3): a player who dropped out while their save waits: it moves to the DM (he presses Roll for them)
  let moved = false;
  for (const r of R.values()) for (const row of r.rows) if (row.st === 'wait' && row.total === null && !playerOf(TABLE.tokById(row.id))) {
    row.st = 'dm';
    moved = true;
  }
  if (moved) draw();
  // rounds nobody touched for 10 minutes go away
  for (const r of R.values()) if (Date.now() - r.at > 600000) closeRound(r.sid);
}

export const saveRounds = () => [...R.values()].map((r) => ({ ...r, rows: r.rows.map((x) => ({ ...x })) }));
export const SAVES_CSS = `
#dnSaves{position:fixed;left:calc(12px * var(--ui,1));top:calc((var(--hudTop,12px) + 64px) * var(--ui,1));z-index:14;width:280px;display:flex;flex-direction:column;gap:8px;transform:scale(var(--ui,1));transform-origin:0 0;font:13px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text)}
#dnSaves[hidden]{display:none}
#dnSaves .round{background:var(--panel);border:1px solid var(--accent);border-radius:12px;padding:10px 12px;box-shadow:0 14px 40px rgba(0,0,0,.55)}
#dnSaves h4{margin:0;font:600 14px Cinzel,Georgia,serif;color:var(--gold2)}#dnSaves .sub{color:var(--muted);font-size:11.5px;margin-bottom:6px}
#dnSaves .sr{display:flex;gap:8px;align-items:center;padding:2px 0}#dnSaves .sr .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dnSaves .sr .v{color:var(--gold2)}
#dnSaves .ff{color:#ffb86a}#dnSaves .ok{color:#7fe08a;font-weight:600}#dnSaves .no{color:#ff8a70;font-weight:600}#dnSaves .dm{margin-top:4px;color:var(--muted)}#dnSaves .dm b{color:var(--gold2)}
#dnSaves .row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
#dnSaves .sr{flex-wrap:wrap}#dnSaves .got{color:var(--muted);font-size:11.5px}#dnSaves .sr button{padding:2px 8px;font-size:11px}
#dnSaves button{font:600 12px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:5px 10px;cursor:pointer}#dnSaves button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.dnDurRow label{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)}.dnDurRow select{font:inherit;font-size:12px;padding:2px 4px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:var(--text)}
.dnDurLeft{font-size:11.5px;color:var(--gold2);margin:2px 0 6px}
`;
