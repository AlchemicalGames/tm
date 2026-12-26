// @ts-check
// the DM table's side of play: the Action bar for monsters on their turn, what players do from theirs (spells,
// markers, healing), saving throws (the players' pop-ups, the monsters' rolls, pass/fail and damage for the DM only),
// concentration checks, conditions with durations on the game clock, Dodge until the next turn, and a small pulse and
// sound when a condition lands. Rules help, never enforce: everything here can be undone from the token menu.
import { RULES } from './dm-rules.js';
import { game, board, net, ui } from '../table-api.js';
import { LEAVES, fxEnding, fxOf } from '../../rules/blocks/fx.js';
import { PL, loadLive, whoOf, hudPanel, fx, dock, seenByPlayers, toPlayer, toPlayers } from '../play/index.js';
import { ABILITY_NAMES, sheetState } from '../../rules/character.js';
import { acNow } from '../../rules/gear.js';
import { DURATIONS, ACTION_SLOTS, resourcesOf } from '../../rules/actions.js';
import { CLS } from '../../rules/blocks/cls.js';
import { noHealFrom, rollMods, saveAbout } from '../../rules/effects.js';
import { autoFails, exhaustionOf } from '../../rules/condition-rules.js';
import { loadSpells, loadSlots } from '../../rules/srd/load.js';
import { hooks, log, logCond, condSaid, damage, setCharHp, sendSheet, charOf, tokenSheet, applySheet, hpMoved } from './dm.js';
import { startBar, setDmApi, actAs } from './action-bar.js';
import { B } from './bar-state.js';
import { usedWords } from './bar-words.js';
import { monsterSlots, monsterResources } from '../../rules/monsters.js';
import { SP, actsStart, saveRolled, saveFx, ownFx, animOf, castFor, smite, placeTpl, areasUp, areaAction, healArea, push, turnUndead, contest, shoveDone, dragAnswer, setSrd, ACTS_CSS, openContests, panel as actsPanel } from './dm-acts.js';
import { coverStart, takeCover } from './dm-cover.js';
import { areaMarks, concOver, putMarks, onTurn as landTurn, tick as landTick } from './dm-land.js';
import { pulse } from './pulse.js';
import { multiattack, altButtons, msSlot, pickOne, startSaveFor as saveFor, turnStarted } from './bar-mon.js'; // monsters' Multiattack, DM table only
import { regenStart, onTurn as regenTurn, onLanded as regenLanded, typesOf } from './dm-regen.js';
import { ridersStart, onHit, onFail, noteUse, released, saveUndone, woundsClose, onTurn as ridersTurn, onMoved as ridersMoved, legendaryOffer } from './dm-riders.js';
import { drainStart, drains, onLanded as drainLanded } from './dm-drain.js';
import { trapsStart } from './dm-traps.js';
import { freed, onLanded as insideLanded, onMoved as insideMoved, swallowStart } from './dm-swallow.js';
import { onLanded as traitsLanded, onTurn as traitsTurn, sunlit, traitsStart } from './dm-mon-traits.js';
import { hitBy, splitStart } from './dm-split.js';
import { hiddenStart } from './dm-hidden.js';
import { absorb, hitsStart, onLanded as hitsLanded, onMoved as hitsMoved, onTurn as hitsTurn } from './dm-mon-hits.js';
import { headsStart, onLanded as headsLanded, onTurnEnd as headsTurn } from './dm-heads.js';
import { concIdle, endOn } from './dm-ends.js';
import { answered, counter, counteredBy } from './dm-counter.js';
import { afterHeal, afterHit, wardUp } from './dm-guard.js';
import { spellsStart, repeatSave, onCast, AURAS, blocks, compel, endOwn, over as spellOver, pxmv, used, onTurn as spellsTurn, onMoved as spellsMoved, tick as spellsTick } from './dm-spells.js';
import { verdictStart, pierceOf, healed, addTo, reactedFrom, sayAgain, answersChanged, dropSpell } from './dm-verdict.js';
import { commander, offerAround, offerDeath, offerSlots } from './dm-offers.js';
import { answeredBy, openFor, openOffers, playerOf, promptsStart, resendTo, settled, take } from './dm-prompts.js';
import { characterHas } from '../../rules/combat/features.js';
import { monsterSave } from '../../rules/combat/read.js';
import { advantage, allIn, concentrationDC, discipleOfLife, relentlessDC, saveAdvantage, saveDamage, saveOutcome, splitParts } from '../../rules/combat/outcome.js';
import { partsOf } from '../../rules/combat/parts.js';
import { cantHave } from '../../rules/combat/facts.js';
import { ONE_TURN, atTurn, turnCounts, turnEnd, untilWords } from '../../rules/turn-ends.js';
import { factsOf, monOf, spendLegendary } from './creature-facts.js';
import { featsStart, worse } from './dm-feats.js';
import { barBack, keptStart } from './kept.js';
import { isMarker } from './creatures.js';
import { dyingTick } from './dm-death.js';
import { rageStart, rageTick, rageTurnOver } from './dm-rage.js';
import { esc } from '../../ui/html.js';
void actAs;

const R = new Map(); // save rounds by id
const HELD = new Map(); // a player's spell that may still be countered: its id → the rolls it has made
const OVER = new Set(); // those that are done: a late damage roll of theirs isn't for anyone else
let panel = null;
let nextDur = 0; // the duration the DM picked for new conditions (token menu)
const seen = new Map(); // token id -> its conditions last time (to notice new ones)
let lastTok = null; // the token whose menu the DM opened last (the Sheet button shows it)
let n = 0;
const sidOf = () => 's' + Date.now().toString(36).slice(-5) + (n++).toString(36);

export { castFor, smite, placeTpl, areasUp, push as pushNow, openOffers }; // for tests and the console
export const ridersNow = () => import('./dm-riders.js'); // for tests and the console
export { barBack, keep, putBack } from './kept.js';
/** `kept`: what a refresh of the page left (kept.js), or null. */
export function dmPlayStart(kept) {
  const st = document.createElement('style');
  st.textContent = SAVES_CSS + ACTS_CSS;
  document.head.append(st);
  rageStart({ setCond, rounds: R });
  keptStart({ rounds: R, draw, last: () => lastTurn, setLast: (id) => (lastTurn = id) });
  B.role = 'dm';
  barBack(kept);
  startBar('dm', { rules: () => RULES.rows });
  setDmApi({ takeCover, fromPlayer, setCond, healTok, logUse, startSave, saveFx, announce, charOf, hpMoved, applySheet, castFor, smite, placeTpl, areasUp, areaAction, healArea, push, turnUndead, contest, commander, sanctSave, counter, monsterSlots, monsterResources, multiattack, altButtons, msSlot, pickOne, take, noDamage, onHit, onFail, noteUse, saveFor, turnStarted, drains, sunlit, vanish, endOn, stopConc, changeBack, pxmv }); // monsters' bars: the DM table only
  ridersStart({ setCond, push, damage, log, compel, startSave });
  drainStart({ healTok });
  swallowStart({ setCond, startSave });
  traitsStart({ startSave, damage });
  splitStart({ log, panel: actsPanel });
  hitsStart({ setCond, healTok });
  headsStart({ healTok });
  promptsStart();
  hiddenStart({ setCond });
  coverStart({ setCond, logUse, panel: actsPanel });
  trapsStart(actsPanel);
  regenStart({ startSave, healTok, log });
  featsStart({ startSave, setCond });
  actsStart({ setCond, startSave, healTok, logUse, announce, concStart, concTag, stopConc, woreOff, repeatSave, appears, comesBack }, []);
  verdictStart({ setCond, owns: (sid) => R.has(sid) || OVER.has(sid), hitBy }); // the DM decides hits and damage (not the save panel’s)
  hooks.addTo.push(addTo, addToRound, (of, roll) => !!PL.addToOpen && PL.addToOpen(of, roll));
  hooks.roll.unshift(seenAttacking);
  hooks.roll.push(onRoll);
  hooks.landed.push(relentless, regenLanded, drainLanded, insideLanded, traitsLanded, hitsLanded, headsLanded, (t, dmg, roll) => dmg > 0 && hitBy(t, typesOf(roll)));
  hooks.landed.push(afterDamage, worse);
  hooks.turn.push(onTurn);
  hooks.welcome.push(resend);
  hooks.rested.push((t) => comesBack(t, 'short'));
  // the spells with lasting mechanics (dm-spells.js)
  spellsStart({ startSave, setCond, concTag, log, damage, placeTpl, charOf });
  Object.assign(SP, { onCast, AURAS, blocks, pxmv });
  hooks.moved.push(spellsMoved, ridersMoved, hitsMoved);
  hooks.moved.push(() => areaMarks());
  hooks.placed.push(insideMoved);
  setInterval(spellsTick, 1000);
  loadSpells().then((s) => setSrd(s)).catch(() => {});
  hudPanel('sheet', {
    open: () => openSheet(),
    close: () => {
      const p = ui.$('rulesPanel');
      if (p && !p.hidden) ui.$('rulesBtn').click();
      const c = document.querySelector('.monCard.pin, #monCard.pin');
      if (c) (ui.monCardHide ? ui.monCardHide(true) : c.remove()); // the sheet sidebar puts it back
    },
    isOpen: () => false,
  });
  setInterval(tick, 1000);
}

/** The token whose menu the DM opened last (hook tokMenu): the Sheet button opens its sheet or stat card. */
export function tokMenu(t, menu) {
  lastTok = t.id;
  import('./give.js').then((g) => g.giveMenu(t, menu)).catch(() => {}); // Give item…
  if (t.tf) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Change back', title: `End ${t.tf.sp || 'its other shape'}: its own shape and hit points again` });
    b.dataset.unform = '1';
    b.onclick = () => { changeBack(t); b.remove(); };
    menu.append(b);
  }
  // how long a condition added now lasts (on the game clock; "until removed" by default)
  const row = document.createElement('div');
  row.className = 'row dnDurRow';
  row.innerHTML = `<label>New conditions last <select aria-label="How long new conditions last">${DURATIONS.map(([s, l]) => `<option value="${s}"${s === nextDur ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  row.querySelector('select').onchange = (e) => (nextDur = +e.target.value);
  const lbl = [...menu.querySelectorAll('.lbl')].find((x) => /Conditions/.test(x.textContent));
  if (lbl && lbl.nextSibling) menu.insertBefore(row, lbl.nextSibling.nextSibling);
  else menu.insertBefore(row, menu.lastElementChild);
  const cdu = t.cdu || {};
  const now = PL.clock ? PL.clock.s : 0;
  const left = Object.entries(cdu).filter(([c]) => (t.cond || []).includes(c)).map(([c, until]) => (turnCounts(t, c, game.CB) ? `${c}: ${untilWords(t.cte[c], t, game.tokById(t.cte[c].who))}` : `${c}: ${Math.max(0, Math.ceil((until - now) / 6))} turns`));
  if (left.length) {
    const p = document.createElement('div');
    p.className = 'dnDurLeft';
    p.textContent = left.join(' · ');
    menu.insertBefore(p, row.nextSibling);
  }
}
function openSheet() {
  // the creature the DM acts as, else the one whose token menu he opened last
  const t = (B.actAs && game.tokById(B.actAs)) || (lastTok && game.tokById(lastTok));
  if (!t) {
    ui.toast('Open a creature’s token menu first: Sheet shows its character sheet or stat card.', true);
    return;
  }
  if (t.k === 'p') return tokenSheet(t);
  if (ui.monCardShow) ui.monCardShow(t, innerWidth - 400, 120, true);
}

// ---- conditions
/** Whose turn it is in a fight, or ''. */
const turnNow = () => (game.CB && game.CB.on && game.CB.started && game.CB.ord[game.CB.pos] ? game.CB.ord[game.CB.pos].id : '');
// markers with their own moment to end (onTurn), whatever the clock says
const OWN_END = ['dodging', 'shielded', 'reckless', 'disengaged', 'dashing', 'feinting'];
/** The turn that ends a condition put on for one turn (undefined: the clock or the DM ends it). `till`: the slot's words. */
function endingTurn(t, c, by, dur, till) {
  if (till && typeof till === 'object') return till;
  const your = by ? by.id : '';
  const fe = fxOf(c);
  if (OWN_END.includes(c) || (fe && fe.ends === 'end of your turn')) return undefined;
  if (till) return turnEnd(till, t.id, your, turnNow());
  // a gift that lasts until the giver's next turn (Zealous Presence), Help, Distracting Strike
  if ((fe && fe.ends === 'start of your next turn') || (your && ['helped', 'distracted'].includes(c))) return turnEnd('start of your next turn', t.id, your, turnNow());
  return dur === ONE_TURN ? turnEnd('', t.id, your, turnNow()) : undefined;
}
/** Add or remove a condition or marker on a token (an action, a spell, a save); `dur` seconds on the clock (0 = until
 *  removed), 6 for one turn: in a fight that is counted in turns (`till`: whose, rules/turn-ends.js). Logs it, and the token
 *  pulses on every screen that sees it. A creature immune to what `by` does to it doesn't get it (the log says so; the
 *  token menu still adds it). Returns whether it has been done. */
export function setCond(t, c, on, by, dur0 = 0, till = /** @type {any} */ ('')) {
  const fe = fxOf(c); // a slot's lasting effect: its marker (Flying, Resistance (fire)…) and how long it lasts
  if (fe && !game.CONDMAP[c]) game.CONDMAP[c] = [c, fe.n + (c.includes('.') ? ` (${c.split('.')[1]})` : ''), fe.n.slice(0, 2), '#9fe0c0'];
  const dur = dur0 || (on && fe && fe.dur) || (on && c === 'goaded' ? ONE_TURN : 0);
  if (!t || !game.CONDMAP[c] || (on && by !== null && isMarker(t))) return false;
  const immune = on && by !== null && by !== t ? cantHave(factsOf(t), c, monOf(by)) || (fe && fe.not && cantHave(factsOf(t), fe.not, monOf(by))) : '';
  if (immune) {
    log(t, [[t.nm || 'Someone', 1], [` is ${immune}`], [' (the token menu can still add it)']], t.k !== 'p');
    return false;
  }
  const turn = on ? endingTurn(t, c, by, dur, till) : undefined;
  const until = dur || c === 'raging' ? (PL.clock ? PL.clock.s : 0) + (dur || 60) : undefined;
  const { had: has } = game.dispatch(on ? { type: 'addCondition', tokenId: t.id, cond: c, until, turn } : { type: 'removeCondition', tokenId: t.id, cond: c });
  if (has === undefined) return false; // the token is gone
  if (c === 'exhaustion') {
    const level = exhaustionOf(t);
    log(t, [[t.nm || 'Someone', 1], [level ? ` has exhaustion level ${level}` : ' is no longer exhausted']], !seenByPlayers(t), 'condition');
    condSaid(t, c, level > 0);
  } else if (!!on !== !!has) logCond(t, c, on, on && by && by !== t ? `from ${by.nm || 'someone'}` : '');
  if (!on && t.wk === c) delete t.wk;
  if (!on && t.nh === c) {
    delete t.nh;
    setCond(t, 'noheal', 0, null);
  }
  if (!on && has && (c === 'swallowed' || c === 'engulfed')) freed(t);
  // what only comes with another condition ends with it (asleep while poisoned)
  if (!on && t.tie) for (const [x, main] of Object.entries(t.tie)) if (main === c || x === c) {
    const { [x]: _, ...left } = t.tie || {};
    t.tie = Object.keys(left).length ? left : undefined;
    if (x !== c) setCond(t, x, 0, null);
  }
  if (c === 'invisible') delete t.ivb; // (whoever put it on says whether it ends with an attack)
  if (!on && has && t.cc && t.cc[c]) delete t.cc[c];
  if (!on && has && t.cmp && t.cmp.c === c) delete t.cmp; // controlled only while charmed
  if (!on && has && (c === 'grappled' || (c === 'restrained' && !t.gb))) released(t); // what the grapple held ends
  // concentration ends — so does the spell; and it ends when the caster can't keep it up
  if (c === 'raging' && on && !has) comesBack(t, 'rage'); // Fanatical Focus: once for each rage
  if (c === 'concentrating' && !on && has) endConc(t);
  dropConc(t);
  game.tokChanged(); // what the caller set beside it (whose mark, the inspiration die) goes out even when the condition was already on
  return true;
}
/** A monster turns invisible: until it attacks, casts or loses its concentration, or (`stays`) just while it concentrates. */
export function vanish(t, n, stays) {
  const cc = concStart(t, n);
  setCond(t, 'invisible', 1, t);
  if (!stays) t.ivb = 1;
  concTag(t, 'invisible', cc);
}
/** It attacked or cast a spell: an invisibility that doesn't survive that ends (the spell, the potion, the ring), and so does the concentration
 *  that held only it. */
export function appears(t, why) {
  if (!t || !t.ivb || !(t.cond || []).includes('invisible')) return;
  const cc = t.cc && t.cc.invisible;
  setCond(t, 'invisible', 0, null);
  log(t, [[t.nm || 'Someone', 1], [` ${why}: the invisibility ends`]], hiddenFrom(t));
  concIdle(cc);
}
// every roll passes here first: an attack gives an invisible creature away (its own roll keeps the advantage)
function seenAttacking(roll) {
  if (roll.who && roll.dice && roll.dice.includes(20) && /attack/i.test(roll.label || '') && !/damage|save/i.test(roll.label)) appears(game.tokById(roll.who.id), 'attacks');
  return false;
}
// ---- concentration. A concentration spell's effects (markers, failed-save conditions, its area, a
// Hold's repeat save) carry the cast's id; when the caster's concentration ends, they end with it. Casting a second
// concentration spell ends the first.
const LOSES = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
/** A creature that can't concentrate any more stops: incapacitated or dead, however it came to that (a hit, the token menu,
 *  a typed number). Knocked out of another shape it is itself again, and keeps the spell. */
function dropConc(t) {
  const cond = t.cond || [];
  if (cond.includes('concentrating') && !t.tf && (LOSES.some((c) => cond.includes(c)) || (t.k !== 'p' && t.hpMax > 0 && t.hp <= 0))) setCond(t, 'concentrating', 0, null);
}
let ccN = 0;
const hiddenFrom = (t) => !seenByPlayers(t);
/** `dur`: the spell's own time in seconds (0: until it is ended). */
export function concStart(me, sp, dur = 0) {
  if (me.ccId) {
    const old = me.ccSp;
    endConc(me, true);
    log(me, [[me.nm || 'Someone', 1], [old === sp ? ` moves ${sp}` : ` starts concentrating on ${sp}: ${old || 'the other spell'} ends`]], hiddenFrom(me)); // Move Hunter's Mark / Hex
  }
  me.ccId = 'c' + Date.now().toString(36) + (ccN++).toString(36);
  me.ccSp = String(sp || 'a spell').slice(0, 40);
  if (me.cdu) delete me.cdu.concentrating; // the old spell's time
  if (me.cte) delete me.cte.concentrating;
  setCond(me, 'concentrating', 1, null, dur);
  return me.ccId;
}
/** Mark a condition on a creature as part of a concentration spell (cc: the cast's id). */
export function concTag(x, c, cc) {
  if (cc && x && c && c !== 'prone') x.cc = { ...(x.cc || {}), [c]: cc };
}
/** The Wisdom save Sanctuary asks of whoever goes for the creature it protects (its caster's DC, kept on the DM's table). */
function sanctSave(me, tgt) {
  if (!tgt || !(tgt.cond || []).includes('sanct')) return;
  startSave({ targets: [me.id], a: 'wis', dc: tgt.sanDc || 0, why: `Sanctuary: attack ${tgt.nm || 'it'}?`, spell: true });
}
let letGo = ''; // why the concentration ending now does: its caster stops it, or its time is up ('': it is broken)
/** The caster lets the spell go (their End button): it isn't broken, so what it summoned goes too. */
export function stopConc(t, why = 'let go') {
  letGo = why;
  try {
    setCond(t, 'concentrating', 0, null);
  } finally {
    letGo = '';
  }
}
/** An effect of a spell has run out: what it leaves on its creature for a turn (Haste's lethargy). */
export function woreOff(t, c) {
  const next = LEAVES.get(c);
  if (next && !(t.cond || []).includes('dead')) setCond(t, next, 1, null, ONE_TURN, 'end of its next turn');
}
/** Its own shape again, when it wants to: a druid's bonus action, or the DM's menu. */
function changeBack(t) {
  if (!t.tf) return;
  if (t.tf.cc && t.tf.cc === t.ccId) return stopConc(t);
  endOwn(t, 'shape', 'by choice');
}
function endConc(t, quiet = false) {
  const id = t.ccId;
  if (!id) return;
  const sp = t.ccSp;
  delete t.ccId;
  delete t.ccSp;
  for (const x of board.V.tokens) {
    for (const [c, cid] of Object.entries(x.cc || {})) {
      if (cid !== id) continue;
      delete x.cc[c];
      if (x.rsv && x.rsv.c === c) delete x.rsv;
      if (x.mkBy && x.mkBy[c] === t.id) delete x.mkBy[c];
      const had = (x.cond || []).includes(c);
      setCond(x, c, 0, null);
      if (had) woreOff(x, c);
    }
  }
  concOver(id);
  spellOver(id, !!letGo);
  const T = board.V.tpls;
  for (let i = T.length - 1; i >= 0; i--) if (T[i].cc === id) T.splice(i, 1);
  areaMarks();
  if (!quiet) log(t, [[t.nm || 'Someone', 1], [letGo ? `: ${sp || 'the spell'} ends (${letGo})` : ` loses concentration: ${sp || 'the spell'} ends`]], hiddenFrom(t));
  game.tokChanged();
}
/**
 * Healing (item 22): never above max HP (the real amount gained is what shows), temporary HP don't stack (the higher
 * stays: `kind` 'temp'), Aid raises max and current HP ('max'). Undead and constructs ignore Cure Wounds and Healing
 * Word (a warning to the DM). `rid`: the healing roll, so the "+N" waits for its dice on every screen (item 16).
 */
export function healTok(t, amount, by, { kind = 'heal', rid = '', spell = '', exact = false, slot = 0, half = false } = {}) {
  if (!t || !(amount > 0)) return;
  if (kind === 'heal' && (t.cond || []).includes('noheal')) return void log(t, [[t.nm || 'Someone', 1], [' can’t regain hit points now']], hiddenFrom(t));
  const m = monOf(t);
  const warn = noHealFrom(spell, m && m.t);
  if (warn) ui.toast(`${t.nm || 'It'}: ${warn}`, true);
  const bc = by && charOf(by);
  if (kind === 'heal' && spell && !exact && characterHas(bc, 'disciple-of-life')) {
    const s = bc.spells.find((x) => x.n.toLowerCase() === spell.toLowerCase());
    if (s) amount += discipleOfLife(s.lvl && Math.max(s.lvl, slot)); // the slot it was cast with
  }
  if (half) { // no further than half its maximum (Preserve Life)
    amount = Math.min(amount, Math.floor((t.hpMax || 0) / 2) - (t.hp || 0));
    if (!(amount > 0)) return void log(by || t, [[spell || 'It', 1], [` does nothing for ${t.nm || 'them'}: already at half their hit points or more`]], hiddenFrom(t));
  }
  const { gained = 0, rule, dead } = game.dispatch({ type: 'applyHealing', tokenId: t.id, amount, kind });
  if (dead) return void ui.toast(`${t.nm || 'They'} is dead: healing does nothing. A reviving spell brings them back, or take Dead off in the token menu.`, true);
  if (rule === 'character') sendSheet(t);
  if (kind === 'heal' && gained > 0) {
    afterHeal(t);
    woundsClose(t);
  }
  const words = kind === 'temp' ? ` gained ${gained} temporary HP` : kind === 'max' ? ` gained ${gained} HP (and max HP)` : ` regained ${gained} HP`;
  log(t, [[t.nm || 'Someone', 1], [words], ...(by && by !== t ? [[' from ' + (by.nm || '')]] : [])], !seenByPlayers(t));
  healed(t, gained, by, { rid, temp: kind === 'temp', fx: by && spell ? animOf(by, spell) : '' }); // everyone sees "+8" (green plusses, the heal sound) once the dice land
}
export function logUse(t, what, tgt, ic = '') {
  const hidden = !seenByPlayers(t); // the party is always seen by the party
  log(t, [[t.nm || 'Someone', 1], [' '], [usedWords(what)], ...(tgt ? [[' on '], [tgt.nm || 'someone', 1]] : [])], hidden);
  // an action's own animation ('@recipe' from its slot, or a plain action's by its icon)
  const rec = String(ic).startsWith('@') ? ic.slice(1) : /shield|uncanny/i.test(what) ? '' : ANN[ic];
  if (!hidden && rec) ownFx(t, [tgt || t], { use: rec });
  if (!hidden) announce(t, what, rec ? '@' : ic);
  used(t, what); // Wild Shape
}
// the plain actions' animations, by their icon (Shield and Uncanny Dodge share Dodge's icon)
const ANN = { dash: 'dash', dis: 'disengage', dodge: 'dodgeup', hide: 'hide', help: 'help', search: 'search', use: 'useobject', ready: 'ready' };
/** An action without a roll is announced on every remote screen and the DM's: "Riza — Dash". */
export function announce(t, what, ic = '') {
  const m = { t: 'ann', who: t.id, nm: String(t.nm || 'Someone').slice(0, 64), act: String(what).slice(0, 80), ...(ic ? { ic: String(ic).slice(0, 12) } : {}) };
  if (net.RS && net.RS.on) toPlayers({ t: 'ann', ...m });
  fx().then((f) => f.announce(m));
}

// ---- what a player did from their bar (hook remoteUp, 'act')
export function fromPlayer(p, d) {
  const me = p.tok && game.tokById(p.tok);
  if (!me) return;
  const tgt = d.to ? game.tokById(d.to) : null;
  if (d.k === 'cond') {
    const t = game.tokById(d.id);
    // (a lasting effect of a slot gets its name in setCond the first time)
    if (!t || !(game.CONDMAP[d.c] || fxOf(d.c || ''))) return;
    if (d.c === 'concentrating' && !d.on && t === me) return stopConc(me);
    if (d.c === 'inspired' && d.on && d.n) t.bi = Math.max(4, Math.min(12, d.n)); // Bardic Inspiration's die
    if (d.on && d.to && t === me && fxOf(d.c)) t.mkBy = { ...(t.mkBy || {}), [d.c]: String(d.to) }; // only against that one (Vow of Enmity)
    if (d.c === 'goaded' && d.on && d.to) t.gd = d.to; // who goaded it (its attacks against others have disadvantage)
    setCond(t, d.c, !!d.on, me, d.c === 'inspired' ? 600 : d.c === 'helped' || d.c === 'disengaged' || d.c === 'dashing' ? 6 : Math.max(0, Math.min(86400, +d.du || 0))); // du — an item's own duration
    if (d.c === 'invisible' && d.on && d.n && (t.cond || []).includes('invisible')) t.ivb = 1; // a potion's or a ring's: until it attacks or casts
    return;
  }
  if (d.k === 'heal') {
    const t = game.tokById(d.id);
    const n = Math.max(0, Math.min(999, Math.round(d.n || 0)));
    if (d.tpl) return healArea(me, d.tpl, n, 6, d.sid || '', d.sp || '');
    if (t) healTok(t, n, me, { kind: d.c === 'temp' ? 'temp' : d.c === 'max' ? 'max' : 'heal', half: d.c === 'half', slot: d.slot || 0, rid: d.sid || '', spell: d.sp || '' });
    return;
  }
  // a contest (grapple, shove, escape), a push or the shove's choice, Turn Undead
  if (d.k === 'contest') return contest(me, d);
  if (d.k === 'push') {
    if (!tgt) return;
    if (d.c === 'prone' || d.c === 'push') return shoveDone(me, tgt, d.c);
    return push(me, tgt, Math.max(1, Math.min(6, d.n || 1)));
  }
  if (d.k === 'onhit') return void playerHit(me, tgt, d); // what their hit does besides damage
  if (d.k === 'sanct') return sanctSave(me, tgt);
  if (d.k === 'turn') return turnUndead(me, d.dc || 0, String(d.sp || '')); // Turn the Unholy by its name
  if (d.k === 'letgo') return void dragAnswer(me, String(d.to || ''), !!d.n); // drag along or let go
  if (d.k === 'pxmv') return void pxmv(me, d); // a player moved their Flaming Sphere, Mage Hand…
  if (d.k === 'react' && d.c === 'verdict') return sayAgain(p, me, d.rid);
  if (d.k === 'react' && d.c === 'nodmg') return noDamage(me, d.sid);
  if (d.k === 'react' && d.c === 'take') return answeredBy(me, d), answersChanged(); // may they still? before their page spends anything
  if (d.k === 'react' && d.c === 'counter') return void answered(me, d);
  if (d.k === 'react') return reactedFrom(me, d); // Shield / Uncanny Dodge / Deflect answered
  if (d.k === 'cover') return takeCover(me);
  if (d.k === 'spot') return void import('./dm-spot.js').then((m) => m.whatIsThere(p, me, d, actsPanel()));
  if (d.k === 'unform') return me.tf && !me.tf.cc ? changeBack(me) : undefined; // (a shape a spell gave them ends with the spell)
  if (d.k === 'use') {
    if (/^Shield \(\+5 AC\)/.test(d.txt || '')) wardUp(me, 'abjuration', 1); // cast from its prompt
    logUse(me, String(d.txt || 'an action'), tgt, d.c || '');
    return;
  }
  // Commander's Strike — the ally gets "attack with your reaction"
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
  if (d.k === 'smite') return smite(me, d);
  if (d.k === 'cast') castOf(me, d);
}
/** A player's spell: an enemy who can counter it gets the chance first (the DM's card); what it rolls meanwhile waits with it. */
function castOf(me, d) {
  const w = d.on ? null : counteredBy(me, String(d.sp || 'a spell'), d.slot || 0);
  if (!w) return castFor(me, d);
  const sid = d.sid || '';
  if (sid) HELD.set(sid, []);
  w.then((on) => {
    const rolls = HELD.get(sid) || [];
    HELD.delete(sid);
    if (on) {
      castFor(me, d);
      for (const roll of rolls) onRoll(roll);
      return;
    }
    if (sid) OVER.add(sid);
    dropSpell(me.id);
    const gone = [d.tpl, ...(d.tpls || [])].filter(Boolean);
    if (gone.length) board.V.tpls = board.V.tpls.filter((T) => !gone.includes(T.id));
    game.tokChanged();
  });
}
// a player's attack the DM called a hit: the slot's other effects (burning, restrained…), read from the DM's own slots
async function playerHit(me, tgt, d) {
  const set = await loadSlots(true);
  const s = set.get(String(d.txt || ''));
  if (s && tgt) onHit({ t: me }, { n: s.name, on: set.hitEffects(s) }, tgt);
}
// ---- a player back on their screen gets the pop-ups still waiting for them again
function resend(p, t) {
  toPlayer(p, { t: 'saveEnd', sid: '*' }); // another character's are not theirs any more
  if (!t) return;
  for (const r of R.values()) for (const row of r.rows) if (row.id === t.id && row.total === null && ['wait', 'dm'].includes(row.st)) {
    row.st = 'wait'; // back at their screen before the DM rolled it for them
    toPlayer(p, askSave(r));
  }
  draw();
  for (const m of openContests(t)) toPlayer(p, m);
  resendTo(p, t);
}
/** The caster won't roll this spell's damage (Done, or their turn has passed): its round waits for none. */
function noDamage(me, sid = '') {
  for (const r of R.values()) if (r.from === me.id && (!sid || r.sid === sid) && r.spellDmg && !r.spec && r.dmgTotal === null) r.spellDmg = false;
  draw();
}
const askSave = (r) => ({ t: 'save', sid: r.sid, a: r.a, why: r.why, ...(r.about ? { ab: r.about } : {}) });
// ---- saving throws
/**
 * A save for one or more creatures: players get a pop-up (Roll / Cancel), the DM rolls for monsters (secret by default).
 * The DC never reaches players; pass/fail shows only here. A condition lands on a fail (cond '-concentrating' ends one);
 * damage (a monster's rider, rolled now and secretly, or a spell's, rolled by its caster) goes on with Apply damage.
 */
export function startSave({ targets, a, dc, why, cond = '', dur = 0, till = '', dmg = null, half = false, from = '', sid = '', spellDmg = false, spec = null, push = null, own = 0, repeat = false, always = false, endOn = '', spell = false, type = '', at0 = '', up1 = '', cc = '', tpls = /** @type {string[]} */ ([]), onFail = null, parts = null, also = null, endAlso = null, marks = null, markDur = 0, alone = false, spare = /** @type {{ n: string, ids: string[] } | null} */ (null), safe = /** @type {string[]} */ ([]), heavy = '', worse = /** @type {any} */ (null), wakes = false, onSave = /** @type {any} */ (null), onDamage = /** @type {any} */ (null), immune = /** @type {any} */ (null), out = /** @type {Record<string, string>} */ ({}), src = /** @type {any} */ (null), low = 0 }) {
  const id = sid || sidOf();
  const r = { sid: id, a, dc, why: String(why).slice(0, 70), cond, dur, till, half, from, rows: [], dmgTotal: null, spellDmg, spec, push, own, repeat, always, endOn, at: Date.now(),
    spell, at0, up1, cc, tpls, onFail, dparts: parts, also, endAlso, marks, markDur, heavy, worse, wakes, onSave, onDamage, immune, src, low, type: type || (spec && spec.type) || (dmg && dmg[0] && dmg[0].type) || '', about: '' }; // the damage type, and whether it's a spell (Magic Resistance)
  r.source = spell ? { spell: true, pierce: pierceOf(game.tokById(from)) } : {}; // (a type its caster is adept in)
  r.about = saveAbout({ alone, spell, type: r.type, conds: [cond, ...[].concat(also || [])].filter(Boolean), why: r.why }); // for what helps only against some (an antitoxin, a Mantle of Spell Resistance)
  for (const tid of targets) {
    const t = game.tokById(tid);
    if (!t) continue;
    const p = playerOf(t);
    if (out[t.id]) { // in the area, but it doesn't get there
      r.rows.push({ id: t.id, st: 'skip', total: null, nat: null, auto: '', none: out[t.id] });
      continue;
    }
    const spared = spare && spare.ids.includes(t.id) ? spare.n : ''; // succeeds, and takes no damage
    const free = spared || (safe.includes(t.id) ? 'Careful Spell' : ''); // succeeds without a roll
    const past = immune && immune(t); // it saved against this before, or is of a 'kind' it does nothing to: nothing to roll
    if (past) {
      r.rows.push({ id: t.id, st: 'skip', total: null, nat: null, auto: '', none: 'immune' });
      log(t, [[t.nm || 'Someone', 1], [` ${past === 'kind' ? 'isn’t affected by' : 'is still immune to'} ${r.why.replace(/^.*?: /, '')}`]], t.k !== 'p');
      continue;
    }
    const auto = free ? '' : autoFails(t, a); // paralyzed, stunned…: nobody rolls (the DM can let it roll from the panel)
    r.rows.push({ id: t.id, st: auto || free ? 'done' : p ? 'wait' : 'dm', total: null, nat: null, auto, ...(free ? { safe: free } : {}), ...(spared ? { spare: spared } : {}) });
    if (p && !auto && !free) toPlayer(p, { t: 'save', sid: id, a, why: r.why, ...(r.about ? { ab: r.about } : {}), ...(heavy === t.id ? { dis: 1 } : {}) });
  }
  if (!r.rows.length) return null;
  R.set(id, r);
  // once the caller has its round (its animation waits for each result)
  setTimeout(() => {
    for (const row of r.rows) if (row.auto) autoFailed(r, row);
      else if (row.safe) settleRow(r, row, 'saved');
      else if (row.none === 'immune') saveRolled(r.sid, row.id, true);
    draw();
  }, 0);
  if (dmg && dmg.length) {
    // a monster's rider damage: rolled once, secretly, now
    const dice = dmg.flatMap((d) => d.dice);
    const bonus = dmg.reduce((s, d) => s + (d.bonus || 0), 0);
    loadLive().then((live) => {
      const roll = live.dm.dmRoll({ dice, bonus: bonus ? [{ v: bonus, k: dmg[0].type || 'damage' }] : [], label: `${r.why}: damage`.slice(0, 80), secret: true, sid: id, who: from || undefined });
      if (roll) {
        r.dmgTotal = roll.total;
        r.parts = splitParts(dmg, roll); // a bite's piercing and fire judged part by part
        if (allIn(r.rows)) applyDamage(r); // a rider's damage lands once every save is in
        else r.pend = true;
      }
      draw();
    });
  }
  // the Lab's table rolls the saves (every one fails) and the damage, and lays it on, by itself
  if (PL.lab) {
    r.auto = true;
    setTimeout(() => rollFor(r), 300);
    setTimeout(() => r.dmgTotal === null && rollDamage(r), 1500); // unless the bar's Roll damage (rolled by itself) got there first
  }
  draw();
  return id;
}
function autoFailed(r, row) {
  const t = game.tokById(row.id);
  if (t) log(t, [[t.nm || 'Someone', 1], [` is ${row.auto} and fails the ${ABILITY_NAMES[r.a]} save`]], !seenByPlayers(t) || t.k !== 'p');
  settleRow(r, row, 'failed');
}
const diceText = (d) => {
  const n = {};
  for (const x of d.dice) n[x] = (n[x] || 0) + 1;
  return Object.keys(n).map((k) => `${n[k]}d${k}`).join(' + ') + (d.bonus ? ` + ${d.bonus}` : '') + (d.type ? ' ' + d.type : '');
};
function onRoll(roll) {
  if (HELD.has(roll.sid)) return HELD.get(roll.sid).push(roll), true;
  const r = roll.sid && R.get(roll.sid);
  if (!r) return !!roll.sid && OVER.has(roll.sid);
  if (/damage/i.test(roll.label)) {
    r.dmgTotal = roll.total;
    r.rid = roll.id;
    if (r.dparts) r.parts = splitParts(r.dparts, roll); // Flame Strike's fire and radiant judged apart
    else if (roll.types && roll.types.length > 1) r.parts = partsOf(roll).map((p) => ({ ...p, type: p.type || r.type }));
    if (r.auto && allIn(r.rows)) applyDamage(r); // the panel's own Roll damage lays it on as it lands
    else if (r.auto) r.pend = true; // once every save is in
    draw();
    return true;
  }
  const row = r.rows.find((x) => x.id === roll.who.id) || (roll.who.id === 'dm' ? r.rows.find((x) => x.st === 'dm' && x.total === null) : null);
  if (!row || row.total !== null || row.st === 'done') return true; // it is settled: a late roll changes nothing
  row.total = PL.lab && r.dc ? Math.min(roll.total, r.dc - 1) : roll.total; // in the Lab every save fails
  row.nat = roll.keep >= 0 ? roll.res[roll.keep] : roll.res[roll.dice.indexOf(20)];
  row.st = 'done';
  settleRow(r, row, saveOutcome({ total: row.total }, r.dc));
  draw();
  return true;
}
/** A roll that changes the damage of a save round still open (Empowered Spell's rerolled dice). */
function addToRound(of, roll) {
  const r = [...R.values()].find((x) => x.rid === of);
  if (!r) return false;
  if (r.applied) return void ui.toast('That damage is already applied: the rerolled dice change nothing.', true), true;
  r.dmgTotal = Math.max(0, r.dmgTotal + roll.total);
  if (r.parts && r.parts.length) r.parts[0].n = Math.max(0, r.parts[0].n + roll.total);
  draw();
  return true;
}
/** A save's result is known: what comes with it (its condition, a push, the damage that waited for it). */
function settleRow(r, row, result) {
  // the caster stopped concentrating while the save was being made: its damage still lands, the rest doesn't
  const gone = !!r.cc && !board.V.tokens.some((x) => x.ccId === r.cc);
  const failed = result === 'failed' && !gone;
  const saved = result === 'saved';
  if (result) saveRolled(r.sid, row.id, saved); // its animation can play; any save's
  // a failed save: the condition lands (or concentration ends) — the DM can undo it from the token menu
  const t = game.tokById(row.id);
  const W = t && failed && r.worse && !row.auto && row.total !== null && r.dc - row.total >= r.worse.by ? r.worse : null; // failed by 5 or more
  if (t && failed && r.cond && !(W && W.instead)) {
    if (r.cond.startsWith('-')) setCond(t, r.cond.slice(1), 0, null);
    else {
      for (const c of [r.cond, ...(r.also || [])]) {
        if (!setCond(t, c, 1, game.tokById(r.from) || undefined, r.dur || 0, r.till)) { // it is immune
          if (c === r.cond) row.imm = c;
          continue;
        }
        concTag(t, c, r.cc); // ends with the caster's concentration
      }
    }
  }
  if (t && failed && r.wakes && !row.imm) t.wk = r.cond;
  if (W && !row.imm) {
    const main = !W.instead && r.cond && !r.cond.startsWith('-') ? r.cond : '';
    row.bad = W.cs.filter((x) => setCond(t, x.c, 1, game.tokById(r.from) || undefined, x.dur || (W.instead ? 0 : r.dur) || 0, W.instead ? '' : r.till)).map((x) => {
      if (x.wakes) t.wk = x.c;
      if (main) t.tie = { ...(t.tie || {}), [x.c]: main };
      return x.c;
    });
  }
  // Hold Person / Hold Monster — a failed save keeps a save for the end of each of its turns; the
  // repeat save that succeeds ends it
  if (t && failed && r.marks) putMarks(t, r.marks, { me: game.tokById(r.from) || t, dur: r.markDur, cc: r.cc });
  if (t && failed && r.onFail) r.onFail(t, !!W); // Polymorph, Command…
  if (t && saved && r.onSave) r.onSave(t);
  // `repeat` may say when ({ when: 'end' | 'start' | 'dmg' | 'action', dmg }) and what a failed repeat does
  // (with no condition, the save ends a compulsion or the other effects)
  const also = [...(r.also || []), ...(r.marks || []).map((m) => m.c)];
  if (t && failed && r.repeat && !row.imm && !(W && W.instead)) t.rsv = { c: r.cond, ...(also.length ? { also } : {}), ...(r.cc ? { cc: r.cc } : {}), ...(r.spell ? { spell: 1 } : {}), a: r.a, dc: r.dc, why: r.why, from: r.from, ...(typeof r.repeat === 'object' ? r.repeat : {}), ...(r.repeat.n === 1 && r.repeat.when === 'end' && turnNow() === t.id ? { wait: 1 } : {}) }; // "at the end of its next turn": not this one's
  if (t && result && r.endOn && !tally(t, saved) && saved) {
    for (const c of [r.endOn, ...(r.endAlso || [])]) if (c !== '*') setCond(t, c, 0, null);
    if (r.endOn === '*') delete t.cmp;
    delete t.rsv;
    if (r.endOn === '*') log(t, [[t.nm || 'Someone', 1], [' shakes it off']], !seenByPlayers(t)); // (a condition's own line says it)
  }
  // Thunderwave's push on a failed save, away from the caster (it stops at walls)
  const by = r.push && game.tokById(r.push.from);
  if (t && by && failed && t.id !== by.id) push(by, t, r.push.sq);
  if (r.pend && allIn(r.rows)) applyDamage(r); // the held damage lands with the last save
  // Relentless Rage, a zombie's Undead Fortitude: a success means 1 hit point instead of 0
  if (t && r.up1 && saved && (t.hp || 0) <= 0) {
    if (t.k === 'p') {
      setCharHp(t, 1, t.thp || 0);
      sendSheet(t);
    } else game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: 1, cond: (t.cond || []).filter((c) => c !== 'dead') } });
    log(t, [[t.nm || 'Someone', 1], [` keeps going: ${r.up1} (1 HP)`]], hiddenFrom(t));
  }
}
/** A repeat that takes several (Flesh to Stone: three successes, or three failures and it is stone). True while it goes on, or once it is lost. */
function tally(t, saved) {
  const R = t.rsv;
  if (!R || !R.n) return false;
  const k = saved ? 'ok' : 'no';
  if (!saved && R.only) return true; // only successes count (Potion of Poison)
  R[k] = (R[k] || 0) + 1;
  if (R[k] < R.n) {
    log(t, [[t.nm || 'Someone', 1], [`: ${R.ok || 0} of ${R.n} successes${R.only ? '' : `, ${R.no || 0} of ${R.n} failures`}`]], t.k !== 'p');
    return true;
  }
  if (saved) return false;
  const by = game.tokById(R.from) || undefined;
  if (R.then) {
    if (R.c) setCond(t, R.c, 0, null);
    if (setCond(t, R.then, 1, by, R.tdur || 0)) concTag(t, R.then, R.cc);
  }
  delete t.rsv; // it stays as it is
  return true;
}
const saveBonus = (t, a) => {
  if (t.k !== 'p') return monsterSave(monOf(t), a);
  const c = charOf(t);
  return c ? c.sv[a] || 0 : 0;
};
async function rollFor(r) {
  const live = await loadLive();
  for (const row of r.rows) {
    if (row.st !== 'dm' || row.total !== null) continue;
    const t = game.tokById(row.id);
    if (!t) continue;
    if (playerOf(t)) toPlayer(playerOf(t), { t: 'saveEnd', sid: r.sid }); // the DM rolls it now
    const v = saveBonus(t, r.a);
    // Bless / Bane dice and advantage (Dodge, Haste, Rage on Strength) on its save too
    const mo = rollMods(t, 'save', r.a, null, null, charOf(t), false, r.about);
    if (r.heavy === t.id) mo.dis.push('Heightened Spell');
    const dice = [20, ...mo.dice.map((d) => d.n)];
    const neg = mo.dice.map((d, i) => (d.sign < 0 ? i + 1 : -1)).filter((i) => i > 0);
    const adv = advantage([...mo.adv, ...saveAdvantage(factsOf(t), r.spell, r.about)], mo.dis);
    for (const d of mo.dice) if (d.use) setCond(t, d.use, 0, null); // Resistance is used up
    live.dm.dmRoll({ dice, ...(neg.length ? { neg } : {}), adv, bonus: [...(v ? [{ v, k: 'Save' }] : []), ...(mo.bonus || [])].slice(0, 6), ...(mo.rr ? { rr: mo.rr } : {}), ...(mo.mn ? { mn: mo.mn } : {}), label: `${ABILITY_NAMES[r.a]} save (${r.why})${mo.dice.length ? ' + ' + mo.dice.map((d) => d.k).join(', ') : ''}`.slice(0, 80), who: t.id, sid: r.sid, secret: true, ...(PL.lab && r.dc ? { under: r.dc } : {}) }); // the results are on the panel, no Show/Hide box
  }
}
// the caster is a monster or NPC, or the DM cast it from his bar: roll the spell's damage from here
async function rollDamage(r) {
  if (!r.spec || r.dmgTotal !== null || r.rolling) return;
  r.rolling = true;
  r.auto = true;
  const live = await loadLive();
  const d = r.spec;
  const roll = live.dm.dmRoll({ dice: d.dice, bonus: d.bonus ? [{ v: d.bonus, k: d.type || 'damage' }] : [], label: `${r.why}: damage`.slice(0, 80), sid: r.sid, who: r.from || undefined, ...(d.md ? { md: d.md } : {}), ...(d.mx ? { mx: 1 } : {}) });
  r.rolling = false;
  if (roll && r.dmgTotal === null) {
    r.dmgTotal = roll.total;
    if (r.dparts || d.parts) r.parts = splitParts(r.dparts || d.parts, roll);
    if (allIn(r.rows)) applyDamage(r);
    else r.pend = true; // held until every save is in
  }
  draw();
}
/** What one creature takes of a round's damage. */
const damageOf = (r, row, t, passed) => saveDamage({ ...r, spare: row.spare || '' }, factsOf(t), passed);
/** It keeps clear of the damage with its reaction (Shield Master): spent, and said. */
function useReaction(t, why) {
  const sh = sheetState(t.sh);
  sh.r = 1;
  applySheet(t, sh);
  log(t, [[t.nm || 'Someone', 1], [`: ${why} — no damage, for its reaction`]], !seenByPlayers(t));
}
/** Somebody may soak some of it up first (Absorb Elements): asked once, and it lands when they have answered, 20 s on, or at the DM's Apply. */
function soaks(r) {
  if (r.asked || PL.lab) return false;
  r.asked = true;
  const from = game.tokById(r.from) || null;
  const extra = { rid: String(r.sid) };
  const more = { types: r.parts && r.parts.length ? r.parts.map((p) => p.type) : [r.type || ''], live: () => !r.applied };
  let any = false;
  for (const row of r.rows) {
    const t = game.tokById(row.id);
    if (!t || row.st === 'skip' || t.k !== 'p' || !(damageOf(r, row, t, passedOf(r, row)).n > 0)) continue;
    if (offerSlots(t, 'damaged', from, extra, 's', more)) any = true;
    if (offerAround('damaged', from, t, extra, 's', more)) any = true;
  }
  if (!any) return false;
  const until = Date.now() + 20000;
  const wait = () => {
    if (r.applied || !R.has(r.sid)) return;
    if (openFor(r.sid) && Date.now() < until) return void setTimeout(wait, 300);
    setTimeout(() => applyDamage(r), 1200); // their resistance is on its way
  };
  wait();
  r.pend = true;
  draw();
  return true;
}
const passedOf = (r, row) => ['saved', 'legendary'].includes(saveOutcome(row, r.dc));
function applyDamage(r) {
  if (!(r.dmgTotal > 0) || r.applied) return;
  // held until every row has a result, then full / half / none per row
  if (!allIn(r.rows)) {
    r.pend = true;
    return draw();
  }
  if (soaks(r)) return;
  r.pend = false;
  settled(r.sid);
  for (const row of r.rows) {
    const t = game.tokById(row.id);
    if (!t || row.st === 'skip') continue;
    const D = damageOf(r, row, t, passedOf(r, row)); // resistances, Evasion (Heat Metal lands anyway)
    if (r.low) D.n = Math.min(D.n, Math.max(0, (t.hp || 0) + (t.thp || 0) - r.low)); // it leaves this many (Harm)
    row.got = D.n;
    row.gotWhy = D.w;
    if (D.guard) useReaction(t, D.guard);
    const types = r.parts && r.parts.length ? r.parts.map((p) => p.type) : [r.type];
    if (!D.n && (r.half || !passedOf(r, row))) {
      hitBy(t, types); // immune to it, and it may still split
      absorb(t, (r.parts && r.parts.length ? r.parts : [{ type: r.type || '', n: r.dmgTotal }]).map((p) => ({ type: p.type, n: Math.floor(p.n * (passedOf(r, row) ? 0.5 : 1)) })));
    }
    if (D.n > 0) damage(t, D.n, { who: whoOf(r.from || 'dm'), label: r.why, types });
    if (D.n > 0 && r.onDamage) r.onDamage(D.n, t, passedOf(r, row));
    if (r.at0 && D.n > 0 && (t.hp || 0) <= 0) for (const c of [].concat(r.at0)) setCond(t, c, 1, game.tokById(r.from) || undefined, r.dur || 3600); // a list (poisoned and paralyzed)
  }
  r.applied = true;
  draw();
}
// Indomitable (fighter 9+) or Diamond Soul (monk 14+, 1 ki): a failed save is rolled again, from the
// class slots' reroll blocks, while a use (or ki) is left; rolling again spends it
const rerollOf = (t) => {
  const c = t && t.k === 'p' && charOf(t);
  if (!c || !CLS.read) return null;
  const sh = sheetState(t.sh);
  const pools = resourcesOf(c);
  return CLS.read.saveRerolls(c).filter((x) => !x.while || (t.cond || []).includes(x.while)).find((x) => { const p = pools.find((r) => r.id === x.res); return p && (sh.rs[x.res] || 0) < p.max; }) || null;
};
const rerollWhy = (t) => {
  const x = rerollOf(t);
  return x ? (x.res === 'ki' ? `${x.n} (1 ki)` : x.n) : '';
};
function rerollRow(r, id) {
  const row = r.rows.find((x) => x.id === id);
  const t = game.tokById(id);
  if (!row || !t || row.again) return;
  const why = rerollWhy(t);
  const x = rerollOf(t);
  if (x) {
    const sh = sheetState(t.sh);
    sh.rs[x.res] = (sh.rs[x.res] || 0) + 1;
    applySheet(t, sh);
  }
  row.again = true;
  reopen(r, row, t, `${why}: roll again`);
  log(t, [[t.nm || 'Someone', 1], [` uses ${why} to roll the save again`]], true);
  draw();
}
/** The DM lets a creature roll the save its condition fails for it. */
function rollAnyway(r, id) {
  const row = r.rows.find((x) => x.id === id);
  const t = game.tokById(id);
  if (!row || !t || !(row.auto || row.safe || row.none) || r.applied) return;
  row.auto = '';
  delete row.none;
  delete row.spare;
  row.safe = '';
  reopen(r, row, t, 'roll anyway');
  draw();
}
/** What a failed save of this round put on. */
const putOn = (r, row) => [...(row.bad || []), ...(r.cond && !r.cond.startsWith('-') ? [r.cond, ...(r.also || [])] : []), ...(r.marks || []).filter((m) => !m.self).map((m) => m.c)];
/** A settled save is open again: what the failure put on comes off, and its player (or the DM) rolls. */
function reopen(r, row, t, why) {
  for (const c of putOn(r, row)) if ((t.cond || []).includes(c)) setCond(t, c, 0, null);
  if (r.repeat) delete t.rsv;
  saveUndone(t, r.from);
  const p = playerOf(t);
  row.total = null;
  row.nat = null;
  delete row.imm;
  delete row.bad;
  row.st = p ? 'wait' : 'dm';
  if (p) toPlayer(p, { t: 'save', sid: r.sid, a: r.a, why: `${r.why} (${why})`.slice(0, 70), ...(r.about ? { ab: r.about } : {}) });
}
// a raging barbarian (11+) drops to 0: a Constitution save, DC 10 (+5 each time until a rest), for 1 HP instead
function relentless(t) {
  if (!t || t.k !== 'p' || (t.hp || 0) > 0 || !(t.cond || []).includes('raging')) return;
  const c = charOf(t);
  if (!characterHas(c, 'relentless-rage')) return;
  const n = t.rrN || 0;
  t.rrN = n + 1;
  startSave({ targets: [t.id], a: 'con', dc: relentlessDC(n), why: `${t.nm || 'Someone'}: Relentless Rage`, up1: 'Relentless Rage' });
}
// Legendary Resistance — the DM turns a failed save into a success (the condition comes off again)
function useLegendary(r, id) {
  const row = r.rows.find((x) => x.id === id);
  const t = game.tokById(id);
  if (!row || !t || row.lr || !spendLegendary(t)) return;
  row.lr = true;
  for (const c of putOn(r, row)) setCond(t, c, 0, null);
  if (r.repeat) delete t.rsv;
  saveUndone(t, r.from);
  if (r.onSave) r.onSave(t);
  log(t, [[t.nm || 'Someone', 1], [' uses Legendary Resistance: the save succeeds']], true);
  draw();
}
function closeRound(sid) {
  const r = R.get(sid);
  if (!r) return;
  for (const row of r.rows) {
    const p = row.st === 'wait' && playerOf(game.tokById(row.id));
    if (p) net.rsTo(p, { t: 'saveEnd', sid });
  }
  R.delete(sid);
  OVER.add(sid);
  if (OVER.size > 60) OVER.delete(OVER.values().next().value);
  // an instantaneous area (Fireball, a breath weapon) clears once its round is done; lasting zones stay
  const over = r.tpls.filter((id) => ![...R.values()].some((o) => o.tpls.includes(id)));
  if (over.length && board.V.tpls.some((q) => over.includes(q.id))) {
    const T = board.V.tpls;
    for (let i = T.length - 1; i >= 0; i--) if (over.includes(T[i].id)) T.splice(i, 1);
    game.tokChanged();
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
      if (b.dataset.do === 'anyway') rollAnyway(r, b.dataset.id);
    });
    dock(panel);
  }
  const list = [...R.values()]; // all of them: the dock scrolls
  if (list.length && panel.dataset.n !== String(R.size)) dock(panel); // a new round: on top
  panel.dataset.n = String(R.size);
  panel.hidden = !list.length;
  panel.innerHTML = list.map((r) => {
    const rows = r.rows.map((row) => {
      const t = game.tokById(row.id);
      const pass = saveOutcome(row, r.dc) && passedOf(r, row); // null: not rolled, or no DC
      // what the damage did to it (resists, immune, Evasion), and Legendary Resistance for a monster that failed
      const D = t && r.dmgTotal > 0 && row.st !== 'skip' ? (r.applied && row.got !== undefined ? { n: row.got, w: row.gotWhy || '' } : damageOf(r, row, t, pass === true)) : null;
      const L = pass === false && t && t.k !== 'p' ? factsOf(t).legendary : null;
      const any = (row.auto || row.safe || row.none) && !row.lr && !r.applied ? `<button data-do="anyway" data-sid="${r.sid}" data-id="${esc(row.id)}" title="${row.none ? (row.none === 'immune' ? 'It saved against this before, or the effect ended. Let it roll instead.' : 'The area doesn’t get to it. Let it roll anyway.') : row.safe ? `${row.safe}: this one succeeds without a roll. Let it roll instead.` : `The rules fail this save for a creature that is ${row.auto}. Let it roll instead.`}">Roll anyway</button>` : '';
      const ag = pass === false && !row.auto && !row.again && rerollWhy(t) ? `<button data-do="again" data-sid="${r.sid}" data-id="${esc(row.id)}" title="${rerollWhy(t)}: roll the failed save again (the new roll counts)">Reroll (${rerollWhy(t).split(' (')[0]})</button>` : '';
      const lr = L && L.left ? `<button data-do="lr" data-sid="${r.sid}" data-id="${esc(row.id)}" title="Legendary Resistance: succeed instead (${L.left} of ${L.max} left today)">Succeed instead</button>` : '';
      const got = D && (row.total !== null || row.auto || row.safe || r.applied) ? `<span class="got" title="${esc(D.w)}">${row.got ?? D.n}${D.w ? ' · ' + esc(D.w) : ''}</span>` : '';
      return `<div class="sr"><span class="nm">${esc((t && t.nm) || 'Someone')}</span><span class="v">${row.auto || row.safe || row.none ? row.auto || row.safe || row.none : row.st === 'skip' ? 'didn’t roll' : row.total === null ? (row.st === 'wait' ? 'rolling…' : 'yours to roll') : row.total}</span>${pass === null ? '' : `<span class="${pass ? 'ok' : 'no'}">${row.lr ? 'saved (legendary)' : pass ? 'saved' : 'failed'}</span>`}${(row.bad || []).length ? `<span class="got" title="Failed by ${r.worse.by} or more">also ${esc(row.bad.map((c) => (game.CONDMAP[c] || [c, c])[1].toLowerCase()).join(', '))}</span>` : ''}${row.imm ? `<span class="got">immune: not ${esc(row.imm)}</span>` : ''}${got}${lr}${ag}${any}</div>`;
    }).join('');
    const needDm = r.rows.some((x) => x.st === 'dm' && x.total === null);
    const own = r.spec && r.dmgTotal === null;
    const dmg = r.dmgTotal !== null ? `<div class="dm">Damage <b>${r.dmgTotal}</b>${r.half ? ' (half on a save)' : ''}${r.applied ? ' · applied' : r.pend ? ' · held until every save is in' : ''}</div>` : own ? `<div class="dm">Damage: ${diceText(r.spec)}${r.half ? ', half on a save' : ''}</div>` : r.spellDmg ? '<div class="dm">Waiting for the caster’s damage roll…</div>' : '';
    const ff = r.own ? `<div class="dm ff">Friendly fire: ${r.own === 1 ? 'one of its own side is' : r.own + ' of its own side are'} in it.</div>` : '';
    return `<div class="round"><h4>${esc(r.why)}</h4><div class="sub">${ABILITY_NAMES[r.a]} save${r.dc ? ` · DC ${r.dc}` : ''}${r.cond ? ` · on a fail: ${esc(r.cond.replace(/^-/, 'ends '))}` : ''}</div>${rows}${dmg}${ff}
${r.hand ? '<div class="dm ff">This page was opened again: what else a failed save does is yours to put on.</div>' : ''}<div class="row">${needDm ? `<button data-do="roll" data-sid="${r.sid}" class="primary">Roll for them</button>` : ''}${own ? `<button data-do="rolldmg" data-sid="${r.sid}" class="${needDm ? '' : 'primary'}">Roll damage</button>` : ''}${r.dmgTotal > 0 && !r.applied && !r.pend ? `<button data-do="dmg" data-sid="${r.sid}" class="primary">Apply damage</button>` : ''}<button data-do="close" data-sid="${r.sid}">Done</button></div></div>`;
  }).join('');
  // a finished round closes itself a few seconds after its last result (unless the DM may still
  // spend a Legendary Resistance on it)
  for (const r of list) {
    const done = allIn(r.rows) && !(r.spec && r.dmgTotal === null) && !(r.spellDmg && r.dmgTotal === null) && !(r.dmgTotal > 0 && !r.applied) && !panel.querySelector(`[data-do="lr"][data-sid="${r.sid}"]`);
    if (done && !r.shut) r.shut = setTimeout(() => closeRound(r.sid), 5000);
    if (!done && r.shut) r.shut = clearTimeout(r.shut);
  }
}

// concentration: damage to a concentrating creature → a Constitution save, DC 10 or half the damage; damage that
// drops it ends the spell with no save, so this runs once the damage has landed
function afterDamage(t, dmg) {
  afterHit(t);
  if (!(dmg > 0)) return;
  if (t.wk === 'unconscious' && t.hpMax > 0 && !(t.hp > 0)) { // asleep, now dying: no longer the spell's to end, by damage or by its time
    delete t.wk;
    t.cdu = Object.fromEntries(Object.entries(t.cdu || {}).filter(([k]) => k !== 'unconscious'));
  } else if (t.wk) setCond(t, t.wk, 0, null); // Sleep
  if ((t.cond || []).includes('turned')) setCond(t, 'turned', 0, null); // any damage ends Turn Undead
  dropConc(t);
  if (t.rsv && t.rsv.when === 'dmg' && !(t.cond || []).includes('dead')) repeatSave(t, 'damaged'); // Hideous Laughter, the Charms
  if (!(t.cond || []).includes('concentrating') || !(t.hp > 0 || !(t.hpMax > 0))) return;
  startSave({ targets: [t.id], a: 'con', dc: concentrationDC(dmg, concDC()), why: `${t.nm || 'Someone'}: concentration`, cond: '-concentrating' });
}
// the concentration save's lowest DC, from its slot (actions.slots.json)
const concDC = () => ((/** @type {any} */ (ACTION_SLOTS).find((s) => s.id === 'action.concentration') || {}).always || []).reduce((n, b) => (b.b === 'save' && b.dc) || n, 10);
/** Conditions that end with this turn's start or end (rules/turn-ends.js), on every creature. */
function endWithTurn(who, at) {
  const gone = (/** @type {any} */ e) => at === 'start' && e && !(game.CB.ord || []).some((/** @type {any} */ x) => x.id === e.who); // its turn never comes again
  for (const o of board.V.tokens) {
    for (const c of Object.keys(o.cte || {})) if (gone(o.cte[c])) setCond(o, c, 0, null);
    const { over, next } = atTurn(o, who, at);
    for (const c of over) setCond(o, c, 0, null);
    if (next.length) o.cte = { ...o.cte, ...Object.fromEntries(next.map((c) => [c, { who, at }])) }; // it had this turn to sit out
  }
}
// a creature's turn starts: its Dodge ends
function onTurn(t) {
  if (!t) return fightOver(); // what a spell put on for a turn goes by the clock now
  if (!lastTurn) for (const o of game.CB.ord || []) comesBack(game.tokById(o.id), 'initiative'); // the fight's first turn
  if (lastTurn && lastTurn !== t.id) {
    endWithTurn(lastTurn, 'end');
    const late = game.tokById(lastTurn);
    rageTurnOver(late);
    if (late) noDamage(late); // their Roll damage button went with the turn
    if (late && (late.cond || []).includes('surprised')) setCond(late, 'surprised', 0, null); // over with its first turn
  }
  endWithTurn(t.id, 'start');
  // and any lasting effect that ends at the start of its next turn (blocks/fx.js), but not one that waits for someone else's
  for (const c of new Set(['dodging', 'shielded', 'reckless', ...fxEnding('start of your next turn')])) if ((t.cond || []).includes(c) && !(t.cte && t.cte[c])) setCond(t, c, 0, null);
  // Disengage and Feinting last until the end of the turn they were used in (and the effects that say so)
  for (const o of board.V.tokens) if (o !== t) for (const c of new Set(['disengaged', 'dashing', 'feinting', ...fxEnding('end of your turn')])) if ((o.cond || []).includes(c)) setCond(o, c, 0, null);
  offerDeath(t); // a downed character's turn starts with a death save
  // the one whose turn just ended repeats a Hold save; auras ask the new one for theirs
  const prev = lastTurn && lastTurn !== t.id ? game.tokById(lastTurn) : null;
  lastTurn = t.id;
  spellsTurn(t, prev);
  landTurn(t); // Heroism's temporary hit points
  const c = t.k === 'p' && CLS.read ? charOf(t) : null;
  const up = c && CLS.read.turnHeal ? CLS.read.turnHeal(c) : null; // Survivor
  if (up && t.hp > 0 && (!up.half || t.hp <= Math.floor((t.hpMax || 0) / 2))) healTok(t, up.v, t, { spell: up.n });
  regenTurn(t);
  ridersTurn(t, prev); // damage each turn from a monster's hit
  traitsTurn(t); // Stench, a gaze, sunlight
  if (prev) headsTurn(prev);
  hitsTurn(t, prev);
  legendaryOffer(prev, B, actAs);
}
let lastTurn = '';
/** The fight has ended: what lasts until somebody's next turn, or to the end of one, is over (there isn't another). */
function fightOver() {
  lastTurn = '';
  const over = new Set([...OWN_END, ...fxEnding('start of your next turn'), ...fxEnding('end of your turn')]);
  for (const t of board.V.tokens) {
    delete t.zst; // what an area did to it on a turn of that fight
    if (t.sh && t.sh.th) applySheet(t, { ...t.sh, th: undefined }); // every thrown weapon is picked up again
    for (const c of over) if ((t.cond || []).includes(c) && !(t.cte && t.cte[c])) setCond(t, c, 0, null);
  }
}
/** Uses a feature gives back at a moment ('short' rest, 'initiative'): Sorcerous Restoration, Superior Inspiration. */
export function comesBack(t, on) {
  const c = t && t.k === 'p' && CLS.read && CLS.read.backOn ? charOf(t) : null;
  if (!c) return;
  const sh = sheetState(t.sh);
  let any = '';
  for (const b of CLS.read.backOn(c, on)) {
    const p = resourcesOf(c).find((x) => x.id === b.res);
    const used = sh.rs[b.res] || 0;
    if (!p || !used || (b.empty && used < p.max)) continue;
    sh.rs[b.res] = Math.max(0, used - b.back);
    any = b.n;
  }
  if (!any) return;
  applySheet(t, sh);
  log(t, [[t.nm || 'Someone', 1], [`: ${any}`]]);
}

// once a second: durations run out on the game clock; new conditions pulse with a sound
function tick() {
  const { V } = board;
  if (!V.loaded) return;
  const now = PL.clock ? PL.clock.s : 0;
  landTick();
  rageTick();
  dyingTick();
  // Mage Armor ends when armour is put on
  for (const t of V.tokens) {
    if (!(t.cond || []).includes('marmor')) continue;
    const c = charOf(t);
    if (c && acNow(c, sheetState(t.sh)).armour) {
      setCond(t, 'marmor', 0, null);
      log(t, [[t.nm || 'Someone', 1], [' put armour on: Mage Armor ends']], !seenByPlayers(t));
    }
  }
  for (const t of V.tokens) {
    let timeUp = '';
    const was = seen.get(t.id) || [];
    const cur = t.cond || [];
    const added = cur.filter((c) => !was.includes(c) && c !== 'dead' && c !== 'bloodied');
    if (added.length && seen.has(t.id)) {
      if (nextDur) for (const c of added) if (!(t.cdu && t.cdu[c]) && !(t.cte && t.cte[c])) {
        // the DM's own "1 turn": until the end of its next turn
        t.cdu = { ...(t.cdu || {}), [c]: now + nextDur };
        if (nextDur === ONE_TURN) t.cte = { ...(t.cte || {}), [c]: turnEnd('end of its next turn', t.id, '', turnNow()) };
      }
      pulse(t, game.CONDMAP[added[0]] ? game.CONDMAP[added[0]][3] : '#f3dcab');
    }
    for (const c of Object.keys(t.cdu || {})) {
      if (!cur.includes(c)) delete t.cdu[c];
      else if (now >= t.cdu[c] && !turnCounts(t, c, game.CB)) {
        game.dispatch({ type: 'removeCondition', tokenId: t.id, cond: c });
        if (c === 'exhaustion' && exhaustionOf(t)) continue; // one level less
        logCond(t, c, 0, 'time ran out');
        woreOff(t, c);
        if (c === 'concentrating' && t.ccId) timeUp = 'its time is up';
      }
    }
    for (const c of Object.keys(t.cte || {})) if (!cur.includes(c)) delete t.cte[c];
    // concentration gone another way (its time ran out, the DM's token menu, hit points typed to 0)
    if (t.ccId) dropConc(t);
    if (t.ccId && !(t.cond || []).includes('concentrating')) {
      letGo = timeUp;
      endConc(t);
      letGo = '';
    }
    seen.set(t.id, (t.cond || []).slice());
  }
  // a player who dropped out while their save waits: it moves to the DM (he presses Roll for them)
  let moved = false;
  for (const r of R.values()) for (const row of r.rows) if (row.st === 'wait' && row.total === null && !playerOf(game.tokById(row.id))) {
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
