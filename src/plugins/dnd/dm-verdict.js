// @ts-check
// the DM table's side: the DM decides hits, not the player. A player's attack (or spell attack, or
// opportunity attack) with a target opens "Did it hit?" here — a compact card of the target (AC, HP, conditions,
// resistances, saves), the target pulsing on the map with a line from the attacker (an arrow at the screen edge when it's
// off screen), and Hit · Critical · Missed with the suggestion in yellow. A damage roll opens Apply · Half · Missed ·
// Double the same way (Half yellow when the target resists that damage, Missed when immune, Double when vulnerable).
// Every button always works (the "weakened dragon"): rules help, never enforce. The DM's own rolls get the same buttons
// on their private-roll pop-up (play plug-in reveal.js, through PL.revealHooks).
//
// What the DM picks goes to the players: `verdict` (the roller's result plays out; everyone sees the hit land or the
// miss fly past), and when damage lands `hit` (the hit player sees it, everyone else a floating number; monsters' HP
// never reaches players). Riposte, Sentinel and Parry are offered to players at the moment they apply.
import { game, board, camera, net, ui, library } from '../table-api.js';
import { PL, fx, loadReveal, dock, seenByPlayers, toPlayer, toPlayers } from '../play/index.js';
import { sheetState } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { acNow } from '../../rules/gear.js';
import { readSheet, resourcesOf, supDie } from '../../rules/actions.js';
import { acMods, acWith, canReact, gapFt, sizeRank } from '../../rules/effects.js';
import { monsterSlots } from '../../rules/monsters.js';
import { coverOf, withoutCover } from '../../rules/cover.js';
import { norm } from '../../rules/features.js';
import { d20Of } from '../../rules/dice.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { characterHas, monsterHas } from '../../rules/combat/features.js';
import { sourceOf } from '../../rules/combat/source.js';
import { charOf, damage, log, hooks } from './dm.js';
import { typesOf } from './dm-regen.js';
import { prompt as barPrompt } from './action-bar.js';
import { B, aboutFoe, strike } from './bar-state.js';
import { fxCrit } from '../../rules/blocks/fx.js';
import { struck } from './dm-feats.js';
import { finalBlow } from '../../rules/finisher.js';
import { conditionName } from '../../rules/condition-rules.js';
import { damageTypeIn, heavyArmour } from '../../rules/combat/read.js';
import { afterReactions, attackOutcome, chosenDamage, cutDamage, defenceAgainst, defenceWords, shieldWouldStop, suggestDamage, withShield } from '../../rules/combat/outcome.js';
import { partsOf, sumOf } from '../../rules/combat/parts.js';
import { factsOf, monOf } from './creature-facts.js';
import { answerHit } from './dm-guard.js';
import { stateOf } from './dm-mon-traits.js';
import { inside } from './dm-swallow.js';
import { askEndCombat } from './end-ask.js';
import { esc } from '../../ui/html.js';

let api = {};
let host = null;
const boxes = [];
let lastTarget = '';

export function verdictStart(fns) {
  api = fns;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  loadReveal(); // the pop-ups' look (shared with the DM's private rolls)
  PL.revealHooks.push(revealHook);
  hooks.confirm.push(confirmPlayerRoll);
  hooks.landed.push(landed);
  addEventListener('change', openTick);
  setInterval(follow, 50); // the target's ring follows the camera while a pop-up is open, and its card what happens to it
}

// ---- what a roll is
const FAR = /[rt]/;
/** How it was dealt: m melee, r ranged, t thrown, s spell. A roll says so itself (`how`, or its animation); a spell's by its source,
 *  and what was never an attack's roll (an aura, a trap) like one. */
const howOf = (roll) => String(roll.how || roll.fx || (/s/.test(roll.src || '') || !roll.dice ? 's' : 'm'))[0];
/** Its damage by type: what the roll says of itself, or one type read from its words. @returns {import('../../rules/combat/outcome.js').Part[]} */
const partsFor = (roll, total) => partsOf(roll, total) || [{ type: typeOf(roll), n: total }];

// ---- what the DM needs to know about a target
/** The attacks (roll ids) the target's cover doesn't help against, ticked on the card. */
const OPEN = new Set();
/** The damage rolls the target's own reduction (Heavy Armor Master) doesn't count for, ticked on the card. */
const UNCUT = new Set();
/** A reaction that adds to the target's AC against this attack, ticked on the card: roll id → { id (whose reaction), n, name }. */
const PARRY = new Map();
const PARRIES = new WeakMap(); // a stat block → its Parry, or a Shield for an ally
function parryOf(m) {
  if (!m) return null;
  if (!B.aslots) return null; // the slots aren't here yet
  if (!PARRIES.has(m)) PARRIES.set(m, (monsterSlots(m, B.srd, B.presets, B.aslots || null).r || []).find((x) => x.parry) || null);
  return PARRIES.get(m);
}
/** Who could turn this hit into a miss with a reaction: the target itself (a melee attack), or an ally beside it. */
function parrier(t, roll) {
  const from = roll.who && game.tokById(roll.who.id);
  if (d20Of(roll) === 20) return null;
  const free = (o) => canReact(o, (B.mon.get(o.id) || {}).r) && !(o.cond || []).includes('dead');
  const own = t.k !== 'p' && parryOf(monOf(t));
  if (own && !own.parry.ally && free(t) && (!from || gapFt(from, t, CELL) <= 5 || howOf(roll) === 'm') && !FAR.test(howOf(roll))) return { id: t.id, n: own.parry.n, name: own.n };
  for (const o of board.V.tokens) {
    const p = o !== t && o !== from && o.k !== 'p' && o.lv === t.lv && parryOf(monOf(o));
    if (p && p.parry.ally && t.k !== 'p' && gapFt(o, t, CELL) <= p.parry.ally && free(o)) return { id: o.id, n: p.parry.n, name: `${o.nm || monOf(o).n}: ${p.n}` };
  }
  return null;
}
function parryHTML(t, roll) {
  const on = PARRY.get(roll.id);
  const total = roll.total;
  const p = on || parrier(t, roll);
  const ac = p ? acOf(t, roll) - (on ? on.n : 0) : 0;
  if (!p || !ac || (!on && total < ac)) return '';
  return `<label class="ln" title="Spends its reaction when you decide"><input type="checkbox" data-parry="${esc(roll.id)}" data-by="${esc(p.id)}" data-n="${p.n}" data-name="${esc(p.name)}"${on ? ' checked' : ''}> ${esc(p.name)} with its reaction: +${p.n} AC${total < ac + p.n ? ' (it would miss)' : ' (still a hit)'}</label>`;
}
/** Decided: a ticked parry's reaction is spent. */
function parried(roll) {
  const p = PARRY.get(roll.id);
  if (!p) return;
  PARRY.delete(roll.id);
  const o = game.tokById(p.id);
  if (!o) return;
  stateOf(o).r = 1;
  log(o, [[o.nm || 'It', 1], [` uses its reaction: +${p.n} AC against that attack`]], true);
}
function openTick(e) {
  const d = e.target.dataset || {};
  const id = d.nocover || d.nocut || d.parry;
  if (!id) return;
  const set = d.nocut ? UNCUT : OPEN;
  if (d.parry) {
    if (e.target.checked) PARRY.set(id, { id: d.by, n: +d.n, name: d.name });
    else PARRY.delete(id);
  } else if (e.target.checked) set.add(id);
  else set.delete(id);
  e.target.blur(); // the card with the focus isn't drawn again
  for (const b of boxes) if (b.roll.id === id) draw(b);
  refresh();
}
/** A creature's AC now: a character's from their equipped gear, a monster's from its stat block. `roll`: the attack it is for (some items only help
 *  against ranged ones). */
export function acOf(t, roll = null) {
  if (!t) return null;
  if (roll && OPEN.has(roll.id)) t = withoutCover(t);
  const c = charOf(t);
  const g = c ? acNow(c, sheetState(t.sh), (t.cond || []).includes('marmor')) : null; // Mage Armor
  const plus = acMods(t, 0, g, roll ? { k: 'atk', ranged: FAR.test(howOf(roll)) } : null, (roll && roll.who && roll.who.id) || ''); // Shield, Shield of Faith, Haste, Slow, Barkskin
  const parry = (roll && (PARRY.get(roll.id) || {}).n) || 0;
  if (g) return acWith(g.ac, plus) + parry;
  const m = monOf(t);
  const base = m ? parseInt(m.ac, 10) || null : t.ac || null;
  return base === null ? null : acWith(base, plus) + parry;
}
function cardHTML(t, roll = null) {
  if (!t) return '<div class="tc"><span class="nm">No target picked</span></div>';
  const ac = acOf(t, roll);
  const c = charOf(t);
  const d = factsOf(t).defences;
  const conds = (t.cond || []).filter((x) => game.CONDMAP[x] && x !== 'dead').map((x) => conditionName(t, x, game.CONDMAP[x][1]));
  const m = monOf(t);
  const saves = m ? m.sv || '' : c ? Object.entries(c.sv || {}).map(([k, v]) => `${k.toUpperCase()} ${v >= 0 ? '+' : ''}${v}`).join(' ') : '';
  const line = (k, v, cls = '') => (v ? `<div class="ln ${cls}"><b>${k}</b> ${esc(v)}</div>` : '');
  const g = c ? acNow(c, sheetState(t.sh), (t.cond || []).includes('marmor')) : null;
  return `<div class="tc"><div class="top"><span class="nm">${esc(t.nm || 'Creature')}</span><span class="ac" title="${g ? esc(g.how) : 'Armour Class'}">AC <b>${ac ?? '?'}</b>${g && g.lower ? ' <i>(gear off)</i>' : ''}</span>` +
    `<span class="hp">HP <b>${t.hp ?? '?'}</b>/${t.hpMax ?? '?'}${t.thp ? ` <em>+${t.thp}</em>` : ''}</span></div>` +
    (conds.length ? `<div class="ln cond">${esc(conds.join(' · '))}</div>` : '') +
    (roll && coverOf(t) && isAttack(roll) ? `<label class="ln" title="Its cover doesn’t help against this attack"><input type="checkbox" data-nocover="${esc(roll.id)}"${OPEN.has(roll.id) ? ' checked' : ''}> No cover from this attacker</label>` : '') +
    (roll && isAttack(roll) ? parryHTML(t, roll) : '') +
    (roll && isDamage(roll) && cutDamage(partsFor(roll, roll.total), factsOf(t), sourceFor(roll)).cut ? `<label class="ln" title="It takes this damage in full"><input type="checkbox" data-nocut="${esc(roll.id)}"${UNCUT.has(roll.id) ? ' checked' : ''}> No damage reduction this time</label>` : '') +
    line('Resists', defenceWords(d, 'res'), 'res') + line('Immune', defenceWords(d, 'imm'), 'res') + line('Vulnerable', defenceWords(d, 'vul'), 'weak') + line('Can’t be', factsOf(t).immune.join(', '), 'res') +
    line('Saves', saves) + '</div>';
}
const typeOf = (roll) => (roll.types || []).find(Boolean) || damageTypeIn((roll.bonus || []).map((b) => b.k).join(' ') + ' ' + roll.label);
/** The suggested verdict for an attack roll against a target: 'crit' | 'hit' | 'miss' (and why). */
export function suggestHit(roll, t) {
  // how close: measured on the map; with no attacker there, by the kind of attack (a touch spell is close)
  if (coverOf(t) === 'coverfull' && !OPEN.has(roll.id)) return { v: /** @type {const} */ ('miss'), why: 'full cover: it can’t be targeted directly' };
  const from = roll.who && game.tokById(roll.who.id);
  const gut = inside(t);
  if (gut && from && from !== gut && inside(from) !== gut) return { v: /** @type {const} */ ('miss'), why: `inside ${gut.nm || 'a monster'}: total cover` };
  const close = from && t ? gapFt(from, t, CELL) <= 5 : !FAR.test(howOf(roll));
  return attackOutcome({ natural: d20Of(roll), total: roll.total, ac: acOf(t, roll), close, facts: t ? factsOf(t) : null, critOn: roll.cr || 20, sure: from && t ? fxCrit(from, aboutFoe(t)) : '' });
}
/** What a damage roll comes from: the roll's own tag, or (from a stat card) the monster's Magic Weapons. */
function sourceFor(roll) {
  const from = roll.who && game.tokById(roll.who.id);
  const src = sourceOf(roll.src);
  return { ...(from && from.k !== 'p' && monsterHas(monOf(from), 'magic-weapons') ? { magic: true } : {}), ...src, ...(src.spell ? { pierce: pierceOf(from) } : {}) };
}
/** The damage types a caster's spells do whatever resists them (Elemental Adept). */
export const pierceOf = (from) => {
  const c = from && charOf(from);
  return c && CLS.read && CLS.read.pierces ? CLS.read.pierces(c).map((x) => x.type) : [];
};
/** A damage roll after the target's reactions and what it takes off before anything halves it: { parts, n, why }. */
function cutOf(roll, t, total) {
  const parts = reducedBy(roll, t, partsFor(roll, total));
  return t && !UNCUT.has(roll.id) ? cutDamage(parts, factsOf(t), sourceFor(roll)) : { parts, n: sumOf(parts), why: '' };
}
const isMissiles = (roll) => /^magic missile\b/i.test(roll.label);
/** The suggested way to apply damage: 'apply' | 'half' | 'none' | 'double' | 'each' (its types don't all come to the same). */
export function suggestDmg(roll, t, total = roll.total) {
  if (t && isMissiles(roll) && (t.cond || []).includes('shielded')) return { v: /** @type {const} */ ('none'), why: 'Shield stops magic missiles' };
  const { parts, why } = cutOf(roll, t, total);
  const s = suggestDamage(parts, t ? factsOf(t) : null, sourceFor(roll));
  const cut = s.v === 'none' ? '' : why;
  return cut ? { ...s, why: [cut, s.why].filter(Boolean).join(' · ') } : s;
}
/** The damage buttons, the suggested one marked: [words, value, suggested]. */
const dmgButtons = (s) => [...(s.v === 'each' ? [[`By type (${s.n})`, 'each', true]] : []), ...[['Apply', 'apply'], ['Half', 'half'], ['Missed', 'none'], ['Double', 'double']].map(([l, k]) => [l, k, k === s.v])];
const isAttack = (roll) => !/damage/i.test(roll.label) && /attack|riposte|sentinel/i.test(roll.label) && roll.dice.includes(20);
const isDamage = (roll) => /damage/i.test(roll.label) && roll.total > 0;
const candidates = (from) => {
  const here = board.V.tokens.filter((t) => t.lv === mapScene.cur && (t.hpMax > 0 || t.k === 'p') && (!from || t.id !== from.id) && !(t.cond || []).includes('dead'));
  if (from) here.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  return here;
};
function pickTarget(roll) {
  const from = roll.who && roll.who.id !== 'dm' ? game.tokById(roll.who.id) : null;
  if (roll.to && game.tokById(roll.to)) return game.tokById(roll.to);
  const here = candidates(from);
  return here.find((t) => t.id === lastTarget) || here.find((t) => from && (t.k === 'p') !== (from.k === 'p')) || here[0] || null;
}
const selectHTML = (roll, tgt) => {
  if (roll.to) return '';
  const from = roll.who && roll.who.id !== 'dm' ? game.tokById(roll.who.id) : null;
  return `<label class="sel">Target <select class="tgtSel">${candidates(from).map((t) => `<option value="${esc(t.id)}"${t === tgt ? ' selected' : ''}>${esc(t.nm || 'Token')}</option>`).join('')}</select></label>`;
};

// ---- A1: a player's roll waiting for the DM (hook confirm from dm.js)
function confirmPlayerRoll(roll) {
  if (!roll.who || roll.who.id === 'dm' || roll.hold) return false;
  const atk = isAttack(roll);
  const dmg = isDamage(roll);
  if (!atk && !dmg) return false;
  if (!roll.to && !roll.pend) return false; // an old-style roll: the apply bar takes it
  if (atk && roll.to && howOf(roll) === 'm') strike(roll.who.id, roll.to); // whoever it struck at has no opportunity attack on it (Mobile)
  open(roll, atk ? 'atk' : 'dmg');
  return true;
}
function open(roll, kind) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'dnConfirm';
    document.body.append(host);
  }
  dock(host); // the attack verdicts in the dock above the Action bar
  const box = { roll, kind, el: document.createElement('div'), tgt: pickTarget(roll), extra: 0 };
  box.el.className = 'plConfirm';
  box.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) choose(box, b.dataset.v);
  });
  box.el.addEventListener('change', (e) => {
    if (e.target.matches('.tgtSel')) {
      box.tgt = game.tokById(e.target.value);
      draw(box);
    }
  });
  boxes.push(box);
  host.append(box.el);
  draw(box);
  follow(); // the target's ring shows with the pop-up, not up to 50 ms later
  if (PL.lab) setTimeout(() => boxes.includes(box) && choose(box, kind === 'atk' ? 'hit' : 'apply'), 300); // the Lab
}
function draw(box) {
  const { roll, kind, tgt } = box;
  box.looks = looksOf(tgt);
  const total = roll.total + box.extra;
  const advTxt = roll.adv === 1 ? ' · advantage' : roll.adv === -1 ? ' · disadvantage' : '';
  const bon = (roll.bonus || []).map((b) => `${b.v >= 0 ? '+' : ''}${b.v} ${esc(b.k)}`).join(' ');
  const s = kind === 'atk' ? suggestHit({ ...roll, total }, tgt) : suggestDmg(roll, tgt, total);
  const btns = kind === 'atk' ? [['Hit', 'hit'], ['Critical', 'crit'], ['Missed', 'miss']].map(([l, k]) => [l, k, k === s.v]) : dmgButtons(s);
  box.el.innerHTML = `<h4>${esc(roll.who.nm)} · ${esc(roll.label)}: <b>${total}</b></h4><div class="sub">${kind === 'atk' ? `Did it hit? · d20 ${d20Of(roll) ?? '—'}` : 'Damage'}${advTxt}${bon ? ' · ' + bon : ''}${box.extra ? ` · +${box.extra} added` : ''}</div>` +
    `<div class="cfCard">${cardHTML(tgt, roll)}</div>${selectHTML(roll, tgt)}${s.why ? `<div class="why">Suggested: ${esc(s.why)}</div>` : ''}` +
    `<div class="acts">${btns.map(([l, k, sug]) => `<button type="button" data-v="${k}" class="${sug ? 'sug' : ''}">${l}</button>`).join('')}</div>`;
}
function close(box) {
  const i = boxes.indexOf(box);
  if (i >= 0) boxes.splice(i, 1);
  box.el.remove();
}
function choose(box, v) {
  const { roll, kind } = box;
  const t = box.tgt;
  close(box);
  if (t) lastTarget = t.id;
  if (kind === 'atk') return verdict(roll, v, t);
  landDamage(roll, v, t, roll.total + box.extra);
  sendVerdict(roll, v === 'none' ? 'none' : v, t);
}
/** A roll that adds to one waiting here (Precision Attack, a luck point): the total goes up and the suggestion follows. */
export function addTo(of, roll) {
  const box = boxes.find((b) => b.roll.id === of);
  if (!box) return false;
  if (/luck/i.test(roll.label)) {
    // Lucky: the player rolled another d20 and takes the better one
    const better = d20Of(roll) > d20Of(box.roll) ? roll : null;
    if (better) box.roll = { ...box.roll, res: roll.res, dice: roll.dice, keep: roll.keep, drop: roll.drop, natural: roll.natural, total: roll.total };
  } else box.extra += /\(better total\)$/.test(roll.label) ? Math.max(0, roll.total) : roll.total; // (Savage Attacker: the better of the two)
  draw(box);
  return true;
}

// a miss plays as Blocked (a clang) on a creature in heavy armour or with a shield, else as Dodged
function blocks(t) {
  if (!t) return false;
  const c = charOf(t);
  if (c) {
    const g = acNow(c, sheetState(t.sh));
    return !!(g.heavy || g.shield);
  }
  return heavyArmour(monOf(t));
}
// ---- the verdict: to every screen (the roller's result plays out; the hit lands or the miss flies past)
/** The DM's word on a damage roll: it lands, or (they are immune) does nothing, which can still split a pudding. */
function landDamage(roll, v, t, total) {
  if (!t) return;
  if (v === 'none') return void (suggestDmg(roll, t).v === 'none' && api.hitBy && api.hitBy(t, typesOf(roll)));
  const { parts, n } = cutOf(roll, t, total);
  if (v !== 'each') return damage(t, chosenDamage(n, v), { ...roll, half: v === 'half' });
  // what of each type got through: a troll's regeneration, a vampire's bite and the like go by it (dm-regen.js, dm-drain.js)
  const { defences } = factsOf(t);
  const took = parts.map((p) => ({ type: p.type, n: Math.floor(p.n * defenceAgainst(defences, p.type, sourceFor(roll)).k) }));
  damage(t, sumOf(took), { ...roll, took });
}
/** Does the attacker have something for a target that is already hurt? Only then does its player's page hear that this one isn't. */
function wantsHurt(from) {
  const c = from && from.k === 'p' && charOf(from);
  return !!(c && CLS.read && CLS.read.onHurt(c));
}
function sendVerdict(roll, v, t) {
  const m = { t: 'verdict', rid: roll.id, v: v === 'each' ? 'apply' : v, ...(roll.who && roll.who.id !== 'dm' ? { from: roll.who.id } : {}), ...(t ? { to: t.id } : {}), ...(roll.fx ? { fx: roll.fx } : {}), ...(v === 'miss' && blocks(t) ? { blk: 1 } : {}) };
  const from = roll.who && game.tokById(roll.who.id);
  const mine = { ...m, ...(t && /^(hit|crit)$/.test(v) && t.hpMax > 0 && t.hp >= t.hpMax && wantsHurt(from) ? { full: 1 } : {}) };
  if (net.RS && net.RS.on) {
    if (!('full' in mine)) toPlayers({ t: 'verdict', ...m });
    else for (const p of net.RS.pl.values()) if (p.on) toPlayer(p, p.tok === from.id ? mine : m);
  }
  dispatchEvent(new CustomEvent('tm1:verdict', { detail: mine })); // the DM's own Action bar (a monster's attack)
  if (['hit', 'crit', 'miss'].includes(v) && m.from && m.to) fx().then((f) => f.verdict(m));
}
function verdict(roll, v, t) {
  parried(roll);
  sendVerdict(roll, v, t);
  const from = roll.who && game.tokById(roll.who.id);
  const words = { hit: 'a hit', crit: 'a critical hit', miss: 'a miss' }[v];
  log(from || { nm: roll.who.nm }, [[roll.who.nm, 1], [`: ${roll.label.replace(/\s*\(.*$/, '')} — `], [words, 1]], !!(from && !seenByPlayers(from)));
  const how = howOf(roll);
  if (v !== 'miss' && from && t) struck(from, t, how !== 's');
  // an opportunity attack that hits stops the creature when a feature says so (Sentinel's slot)
  if (v !== 'miss' && from && /opportunity/i.test(roll.label) && t && CLS.read && CLS.read.oaStops(charOf(from))) {
    const { CB } = game;
    const cur = CB && CB.started && CB.ord[CB.pos];
    api.setCond(t, 'stopped', 1, from, 6, { who: cur ? cur.id : t.id, at: 'end' }); // for the rest of this turn
  }
  // a monster's melee attack on a player missed: their reactions for that moment (Riposte, Tipsy Sway…)
  if (v === 'miss' && t && t.k === 'p' && from && from.k !== 'p' && how === 'm') offerSlots(t, 'missed', from);
  if (v !== 'miss' && t && t.k === 'p' && from && from.k !== 'p') offerSlots(t, 'hit', from, {}, how);
  if (v !== 'miss' && t && from) answerHit(t, from, how === 'm' || (how === 's' && gapFt(from, t, CELL) <= 5));
  // Shield — a hit on a player who has it prepared and a slot and reaction free (+5 AC may turn it into a miss)
  if (v !== 'miss' && t && t.k === 'p' && from && from.k !== 'p') {
    const c = charOf(t);
    if (!RX.has(roll.id) && hasShield(c) && d20Of(roll) !== 20) offer(t, 'shield', from, shieldWouldStop(roll.total, acOf(t, roll)) ? { stops: 1 } : {}, true);
  }
}
const playerOf = (t) => {
  if (!t || !net.RS || !net.RS.on) return null;
  for (const p of net.RS.pl.values()) if (p.on && p.tok === t.id && !(net.RS.away && net.RS.away.has(t.id))) return p; // silent for 16 s = no screen
  return null;
};
// ---- reactions offered while the DM decides — rid -> { shield, uncanny, deflect: 'wait' | 'yes' | 'no', red, until, tid }
const RX = new Map();
const WAIT = 20000;
const hasShield = (c) => !!c && (c.spells || []).some((s) => /^shield$/i.test(String(s.n).replace(/^zzz_\s*/i, '').trim()));
function early(roll, atk, t, from) {
  const c = charOf(t);
  if (!c || sheetState(t.sh).r) return;
  const x = { tid: t.id, until: Date.now() + WAIT };
  if (atk) {
    const ac = acOf(t, roll);
    const nat = d20Of(roll);
    // only when +5 AC could turn it into a miss (not a natural 20, and a natural 1 misses anyway)
    if (hasShield(c) && ac && nat !== 20 && nat !== 1 && roll.total >= ac && shieldWouldStop(roll.total, ac) && !(t.cond || []).includes('shielded')) {
      if (offer(t, 'shield', from, { stops: 1, rid: String(roll.id).slice(0, 40) }, true)) x.shield = 'wait'; // (never the total: the roll is still the DM's)
    }
    offerSlots(t, 'attacked', from, {}, howOf(roll)); // Warding Flare, a luck point against the attacker…
  } else {
    const how = howOf(roll);
    const n = Math.min(9999, roll.total);
    if (isMissiles(roll) && hasShield(c) && !(t.cond || []).includes('shielded') && offer(t, 'shield', from, { on: 'missiles', rid: String(roll.id).slice(0, 40) }, true)) x.shield = 'wait';
    if (how !== 's' && offer(t, 'uncanny', from, { n, rid: String(roll.id).slice(0, 40) })) x.uncanny = 'wait';
    if (FAR.test(how) && offer(t, 'deflect', from, { n, rid: String(roll.id).slice(0, 40) })) x.deflect = 'wait';
  }
  if (x.shield || x.uncanny || x.deflect) {
    RX.set(roll.id, x);
    setTimeout(refresh, WAIT + 100);
  }
}
const refresh = () => loadReveal().then((m) => m.revealRefresh && m.revealRefresh());
/** A player answered a reaction offered with a roll id (the DM table hears it from dm-play.js). */
export function reactedFrom(me, d) {
  const x = RX.get(d.rid);
  if (!x || x.tid !== me.id || !['shield', 'uncanny', 'deflect'].includes(d.c)) return;
  x[d.c] = d.on ? 'yes' : 'no';
  if (d.c === 'deflect' && d.on) x.red = Math.max(0, Math.round(d.n || 0));
  // Shield and Uncanny Dodge/Deflect use the reaction: the other offers for this roll are answered too
  if (d.on) for (const k of ['shield', 'uncanny', 'deflect']) if (k !== d.c && x[k] === 'wait') x[k] = 'no';
  refresh();
}
const pending = (x) => !!x && Date.now() < x.until && ['shield', 'uncanny', 'deflect'].some((k) => x[k] === 'wait');
/** The suggestion with the target's reactions counted: { v, why, wait }. */
function reacted(roll, s, atk, t) {
  const x = RX.get(roll.id);
  if (!x || !t || x.tid !== t.id) return s;
  const who = t.nm || 'They';
  if (pending(x)) return { ...s, wait: `Waiting for ${who}: ${x.shield === 'wait' ? 'Shield' : x.uncanny === 'wait' && x.deflect === 'wait' ? 'Uncanny Dodge or Deflect Missiles' : x.uncanny === 'wait' ? 'Uncanny Dodge' : 'Deflect Missiles'}…` };
  if (atk && x.shield === 'yes') return withShield({ natural: d20Of(roll), total: roll.total, ac: acOf(t, roll), critOn: roll.cr || 20 }); // Shield's +5 is on now (acMods)
  if (!atk && x.shield === 'yes') return { v: 'none', why: 'Shield stops magic missiles' };
  if (!atk && (x.uncanny === 'yes' || x.red > 0)) {
    const n = sumOf(reducedBy(roll, t, partsFor(roll, roll.total)));
    return { ...s, why: `${s.why ? s.why + ' · ' : ''}${x.red > 0 ? `−${x.red} (Deflect Missiles)` : ''}${x.red > 0 && x.uncanny === 'yes' ? ', ' : ''}${x.uncanny === 'yes' ? 'halved (Uncanny Dodge)' : ''}: ${n} damage` };
  }
  return s;
}
/** A roll's damage after the reactions this target answered it with. */
function reducedBy(roll, t, parts) {
  const x = RX.get(roll.id);
  return x && t && x.tid === t.id ? afterReactions(parts, { reduce: x.red, halve: x.uncanny === 'yes' }) : parts;
}
export const reactions = () => [...RX.entries()].map(([rid, x]) => ({ rid, ...x }));
/** offer a player every reaction slot they have for this moment (their trigger blocks): an attack with it
 *  ('strike': Riposte, Sentinel, Brace, Polearm Master), a damage reduction ('reduce': Parry) or anything else ('slot').
 *  Uncanny Dodge, Deflect Missiles and Shield keep their own offers (the DM's suggestion waits for them). `how`: how it was attacked (howOf). */
export function offerSlots(t, on, other, extra = {}, how = 'm') {
  const c = charOf(t);
  if (!c || !CLS.read || sheetState(t.sh).r || (!playerOf(t) && t.k !== 'p')) return false;
  let any = false;
  for (const x of CLS.read.reactsTo(c, on)) {
    if (x.halve || (x.reduce && on === 'ranged hit') || (x.trigHow === 'melee' && how !== 'm')) continue;
    if (x.cost && !canPayRes(t, c, x.cost)) continue;
    if (x.trigSize === 'large' && other && sizeRank(other, library.srd) < 3) continue; // Giant Killer
    const kind = x.wpn ? 'strike' : x.reduce ? 'reduce' : 'slot';
    const d = (x.ownRide && x.ownRide.sup) || (x.reduce && x.reduce.sup) ? supDie(c, sheetState(t.sh).rs.sup || 0) : 0;
    if (offer(t, kind, other, { ...extra, on, sid: String(x.id).slice(0, 40), sn: String(x.n).slice(0, 64), ...(d ? { d } : {}) }, true)) any = true;
  }
  return any;
}
// a cost the character can still pay from their counters (superiority dice, ki, a feature's own uses)
function canPayRes(t, c, cost) {
  const used = sheetState(t.sh).rs || {};
  const pools = resourcesOf(c);
  return Object.entries(cost).every(([k, n]) => {
    const p = pools.find((r) => r.id === k);
    return !p || p.max - (used[k] || 0) >= n;
  });
}
/** Offer a player a reaction they have (Uncanny Dodge, Deflect Missiles, Shield, a trigger slot) — only if the reaction is free. */
export function offer(t, kind, other, extra = {}, known = false) {
  const p = playerOf(t);
  const c = charOf(t);
  if (!c || sheetState(t.sh).r || (!p && t.k !== 'p')) return;
  const names = readSheet(c).acts.map((a) => norm(a.n));
  const want = { uncanny: 'uncanny dodge', deflect: 'deflect missiles' }[kind];
  // Uncanny Dodge and Deflect Missiles from the class slots' trigger blocks (a rogue 5+, a monk 3+, a Hunter 15+)
  if (!known && !(want && names.some((n) => n.startsWith(want))) && !((kind === 'uncanny' || kind === 'deflect') && CLS.read && CLS.read.reacts(c, kind))) return;
  const msg = { t: 'prompt', kind, id: other ? other.id : '', nm: other ? String(other.nm || 'A creature').slice(0, 64) : '',
    d: 0, ...extra };
  if (p) sent(t, msg);
  else dmPrompt(t, msg); // no screen (dropped out, in person, nobody plays it): the DM's pop-up
  return true;
}
/** a downed character's turn starts: a death save pop-up (theirs, or the DM's when they have no screen). */
export function offerDeath(t) {
  const c = charOf(t);
  const ds = sheetState(t.sh).ds;
  if (!c || t.k !== 'p' || (t.hp || 0) > 0 || (t.cond || []).includes('dead') || ds[0] >= 3 || ds[1] >= 3) return false;
  const msg = { t: 'prompt', kind: 'death', id: t.id, nm: String(t.nm || 'You').slice(0, 64) };
  const p = playerOf(t);
  if (p) sent(t, msg, ds[0] + ds[1]);
  else dmPrompt(t, msg);
  return true;
}
// ---- prompts sent to a player, kept so a player who reconnects gets the ones still open again
const SENT = new Map(); // token id -> [{ msg, at, ds }]
function sent(t, msg, ds = -1) {
  const p = playerOf(t);
  if (p) toPlayer(p, msg);
  const L = (SENT.get(t.id) || []).filter((o) => Date.now() - o.at < 600000);
  L.push({ msg, at: Date.now(), ds });
  SENT.set(t.id, L.slice(-6));
}
/** The prompts still waiting for this token's player: reactions not yet answered (a minute at most), a death save not rolled. */
export function openPrompts(t) {
  const L = SENT.get(t.id) || [];
  const out = L.filter(({ msg, at, ds }) => {
    if (msg.kind === 'death') {
      const s = sheetState(t.sh).ds;
      return (t.hp || 0) <= 0 && s[0] + s[1] === ds && Date.now() - at < 600000;
    }
    if (msg.rid) {
      const x = RX.get(msg.rid);
      return pending(x) && x[msg.kind] === 'wait';
    }
    return Date.now() - at < 60000;
  });
  SENT.set(t.id, out);
  return out.map((o) => o.msg);
}
/** a reaction offered to a party member with no screen goes to the DM, acting as them for that moment. */
function dmPrompt(t, msg) {
  const prev = B.actAs || '';
  B.actAs = t.id; // only while the pop-up is made (an aim the DM has going isn't touched); a click on it acts as them
  try {
    barPrompt({ ...msg, for: t.nm || 'Them' });
  } finally {
    B.actAs = prev;
  }
}
/** Commander's Strike: a player gave up an attack; their ally gets "attack with your reaction (+dN damage)". */
export function commander(me, ally) {
  const c = charOf(me);
  const p = playerOf(ally);
  if (!p) {
    ui.toast(`${ally.nm || 'That creature'} isn’t a player: Commander’s Strike is yours to run.`, true);
    return;
  }
  toPlayer(p, { t: 'prompt', kind: 'commander', id: me.id, nm: String(me.nm || 'An ally').slice(0, 64), d: c ? supDie(c, Math.max(0, (sheetState(me.sh).rs.sup || 1) - 1)) : 8 });
}
// a monster attacks someone: a player next to it (not the target) with an 'ally attacked' reaction (Sentinel, Protection)
function sentinels(from, to, how) {
  if (!from || from.k === 'p') return;
  for (const t of board.V.tokens) {
    if (t.k !== 'p' || t.id === (to && to.id) || t.lv !== from.lv || !(t.hp > 0)) continue;
    const ft = Math.max(Math.abs(t.x - from.x), Math.abs(t.y - from.y)) / CELL;
    if (ft <= ((t.sz || 1) + (from.sz || 1)) / 2 + 0.05) offerSlots(t, 'ally attacked', from, {}, how);
  }
}
// damage landed on a token (hook from dm.js): players see it (A4); Parry is offered for melee damage
// the damage number shows over monsters too (the number applied, never their HP), on every screen,
// once that damage roll's dice have landed there (`rid`); "(resisted)" when it was halved
function landed(t, n, roll) {
  const mon = t.k !== 'p';
  const by = roll && roll.who ? roll.who.nm : '';
  /** @type {any} */
  const m = { t: 'hit', to: t.id, n: Math.min(9999, n), ...(mon ? { mon: 1 } : {}), type: roll ? typeOf(roll) : '', ...(roll && roll.half ? { half: 1 } : {}), by: String(by || 'Something').slice(0, 64), ...(roll && roll.id ? { rid: String(roll.id).slice(0, 40) } : {}) };
  if (roll && n > 0 && finalBlow(t, board.V.tokens, game.CB, B.house.fin)) m.fin = 1; // it kills the last enemy
  if (n > 0 && B.house.endq && finalBlow(t, board.V.tokens, game.CB, 1)) askEndCombat(t, !!m.fin); // end combat?
  if (net.RS && net.RS.on && seenByPlayers(t)) toPlayers({ t: 'hit', ...m });
  fx().then((f) => f.message(m));
  const from = roll && roll.who && roll.who.id !== 'dm' ? game.tokById(roll.who.id) : null;
  // Parry and the like (Uncanny Dodge and Deflect Missiles are offered on the damage pop-up, before it lands)
  if (!mon && n > 0 && from && from.k !== 'p' && howOf(roll) === 'm') offerSlots(t, 'damaged', from, { n });
}
/** Healing landed: "+8" over the creature on every screen (players and NPCs), green plusses, the heal sound. */
export function healed(t, n, by, { rid = '', temp = false, fx: own = '' } = {}) {
  // the healing slot's own animation goes first, held, and plays with the number when this lands
  if (own && by && by.id) {
    const o = { t: 'fx', kind: 'own', from: by.id, fx: '@' + own, tgts: [t.id], hold: 1 };
    if (net.RS && net.RS.on && seenByPlayers(t)) toPlayers(o);
    fx().then((f) => f.message(o));
  }
  const m = { t: 'hit', to: t.id, n: -Math.min(9999, n), heal: 1, ...(temp ? { temp: 1 } : {}), ...(t.k !== 'p' ? { mon: 1 } : {}), by: String((by && by.nm) || 'Someone').slice(0, 64), ...(rid ? { rid: String(rid).slice(0, 40) } : {}) };
  if (net.RS && net.RS.on && seenByPlayers(t)) toPlayers({ t: 'hit', ...m });
  fx().then((f) => f.message(m));
}

// ---- A9: the DM's own private roll's pop-up gets these buttons when it has a target
function revealHook(roll) {
  if (roll.sid && api.owns(roll.sid)) return null; // a save round's: its panel applies it, once, to those who were in it
  const atk = isAttack(roll);
  const dmg = isDamage(roll);
  if (!atk && !dmg) return null;
  if (!document.querySelector('#plReveal .plConfirm')) revealLooks = allLooks();
  let tgt = pickTarget(roll);
  const from = roll.who && roll.who.id !== 'dm' ? game.tokById(roll.who.id) : null;
  if (atk && roll.to) sentinels(from, tgt, howOf(roll));
  // Shield is offered before the verdict, Uncanny Dodge and Deflect Missiles before the damage lands;
  // the suggestion waits for the answer (or 20 s) and then counts it
  const asked = new Set();
  const ask = () => {
    if (!tgt || tgt.k !== 'p' || !from || from.k === 'p' || asked.has(tgt.id)) return;
    asked.add(tgt.id);
    early(roll, atk, tgt, from);
  };
  if (!RX.has(roll.id)) ask();
  let total = roll.total;
  const S = () => reacted(roll, atk ? suggestHit({ ...roll, total }, tgt) : suggestDmg(roll, tgt, total), atk, tgt);
  const screenOf = () => tgt && tgt.k === 'p' && playerOf(tgt);
  return {
    /** Another target picked on the pop-up: its card, its suggestion, its reactions. */
    aimAt(id) {
      tgt = game.tokById(id);
      ask();
    },
    /** The DM changed the total. */
    set total(n) {
      total = n;
    },
    get tgt() {
      return tgt;
    },
    get card() {
      return cardHTML(tgt, roll) + selectHTML(roll, tgt);
    },
    get why() {
      const s = S();
      return (s.why ? `Suggested: ${esc(s.why)}` : '') + (s.wait ? `<div class="wait">${esc(s.wait)}</div>` : '');
    },
    get buttons() {
      const s = S();
      return atk ? [['Hit', 'hit', s.v === 'hit'], ['Critical', 'crit', s.v === 'crit'], ['Missed', 'miss', s.v === 'miss']]
        : dmgButtons(s);
    },
    // damage to a player: shown to the hit player by default
    get mode() {
      return dmg && screenOf() ? 'only' : 'show';
    },
    get only() {
      return screenOf() ? { id: tgt.id, nm: tgt.nm || 'them' } : null;
    },
    choose(v, mode, n) {
      if (tgt) lastTarget = tgt.id;
      if (atk) return verdict({ ...roll, total: n }, v, tgt);
      landDamage(roll, v, tgt, n);
      sendVerdict(roll, v, tgt);
    },
  };
}

// ---- the map: the target pulses with a ring and a line from the attacker; off screen, an arrow at the edge
let svg = null;
const looksOf = (t) => (t ? [t.id, t.hp, t.hpMax, t.thp, t.nm, (t.cond || []).join(), JSON.stringify(t.sh || null), (t.wear || []).join(), (B.mon.get(t.id) || {}).r].join('|') : '');
/** A card on show says how its target is now: Shield went up, it was healed, another hit landed first. */
const keepTrue = () => {
  for (const b of boxes) {
    if (b.tgt) b.tgt = game.tokById(b.tgt.id) || null;
    if (b.looks !== looksOf(b.tgt) && !b.el.querySelector('select:focus')) draw(b);
  }
  const looks = allLooks();
  if (revealLooks !== looks) refresh();
  revealLooks = looks;
};
const allLooks = () => board.V.tokens.map(looksOf).join('/');
let revealLooks = ''; // how everyone was when the DM's own open cards were last drawn
function follow() {
  const box = boxes[boxes.length - 1];
  const reveal = document.querySelector('#plReveal .plConfirm');
  if (box || reveal) keepTrue();
  const tgtId = box && box.tgt ? box.tgt.id : reveal ? (document.querySelector('#plReveal .tgtSel') || {}).value || lastTarget : '';
  const fromId = box && box.roll.who ? box.roll.who.id : '';
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'dnHi';
    document.body.append(svg);
    svg.addEventListener('click', (e) => {
      const a = e.target.closest('[data-pan]');
      if (a) panTo(game.tokById(a.dataset.pan));
    });
  }
  const t = (box || reveal) && tgtId ? game.tokById(tgtId) : null;
  if (!t || t.lv !== mapScene.cur) {
    if (svg.innerHTML) svg.innerHTML = '';
    return;
  }
  const { view } = camera;
  const b = view.getBoundingClientRect();
  const P = (o) => [b.left + camera.panX + o.x * camera.zoom, b.top + camera.panY + o.y * camera.zoom];
  const [x, y] = P(t);
  const r = Math.max(14, ((t.sz || 1) * CELL * camera.zoom) / 2) * 1.3;
  const f = fromId && game.tokById(fromId);
  const on = x > b.left && x < b.right && y > b.top && y < b.bottom;
  let html = '';
  if (f && f.lv === t.lv) {
    const [fx0, fy0] = P(f);
    html += `<line x1="${fx0}" y1="${fy0}" x2="${x}" y2="${y}" class="ln"/>`;
  }
  if (on) html += `<circle cx="${x}" cy="${y}" r="${r}" class="ring"/>`;
  else {
    const cx = (b.left + b.right) / 2;
    const cy = (b.top + b.bottom) / 2;
    const a = Math.atan2(y - cy, x - cx);
    const k = Math.min((b.width / 2 - 40) / Math.abs(Math.cos(a) || 1e-6), (b.height / 2 - 40) / Math.abs(Math.sin(a) || 1e-6));
    const ax = cx + Math.cos(a) * k;
    const ay = cy + Math.sin(a) * k;
    html += `<g data-pan="${esc(t.id)}" class="arrow" transform="translate(${ax} ${ay}) rotate(${(a * 180) / Math.PI})"><circle r="22"/><path d="M-8 -9 10 0 -8 9z"/></g>`;
  }
  if (svg.innerHTML !== html) svg.innerHTML = html;
}
function panTo(t) {
  if (t) camera.centreOn(t);
}

const CSS = `
#dnConfirm{position:fixed;right:calc(12px * var(--ui,1));top:calc((var(--hudTop,12px) + 64px) * var(--ui,1));z-index:32;display:flex;flex-direction:column;gap:8px;transform:scale(var(--ui,1));transform-origin:100% 0}
#dnHi{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:7}
#dnHi .ring{fill:none;stroke:#ffd84a;stroke-width:3;animation:dnHiP 1s ease-in-out infinite}
#dnHi .ln{stroke:#ffd84a;stroke-width:2;stroke-dasharray:8 6;opacity:.8}
#dnHi .arrow{pointer-events:auto;cursor:pointer}#dnHi .arrow circle{fill:var(--panel);stroke:#ffd84a;stroke-width:2}#dnHi .arrow path{fill:#ffd84a}
@keyframes dnHiP{50%{stroke-opacity:.35;stroke-width:6}}
`;
