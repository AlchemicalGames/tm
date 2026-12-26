// @ts-check
// Stat-block traits that go with a hit, on the DM table (rules/mon-traits.js reads their words): dice it may add (Martial
// Advantage, Sneak Attack), what it does when it brings somebody down or is brought down itself, an attack back as its
// reaction, an image that throws attackers off until it is struck, and damage that heals it. Always a button or a card: the
// DM decides.
import { creatures } from './creatures.js';
import { game } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { canReact, gapFt } from '../../rules/effects.js';
import { absorbs, atZeroOf, extrasOf, moreReactions, rampageOf, relentlessOf, strikesBack, thornsOf } from '../../rules/mon-traits.js';
import { idOf } from '../../rules/monsters.js';
import { attacksReaching } from '../../rules/combat/opportunity.js';
import { monsterHas } from '../../rules/combat/features.js';
import { monOf } from './creature-facts.js';
import { actAs, selectTab } from './action-bar.js';
import { reactAttack } from './reactions.js';
import { actorOf } from './dm-prompts.js';
import { card, hurt, name, partSay, skip } from './dm-mon-traits.js';
import { headsNow } from './dm-heads.js';
import { stateOf } from './bar-state.js';
import { log } from './dm.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: setCond, healTok */
let api = null;
export const hitsStart = (/** @type {any} */ a) => (api = a);
const has = (/** @type {any} */ t, /** @type {string} */ c) => (t.cond || []).includes(c);
const OUT = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
const awake = (/** @type {any} */ t) => !OUT.some((c) => has(t, c));

// ---- dice a hit may add, once a turn
/** @type {Set<string>} creature and trait: used this turn */
const USED = new Set();
/**
 * A button for each trait that adds dice to this hit, suggested when it applies.
 * @param {string} sneak whether Sneak Attack would apply, in words (bar-flow.js sneakWhy)
 * @param {(t: any, d: any) => any} hit rolls the damage
 */
export function extraButtons(A, t, tgt, btns, crit, hit, sneak) {
  if (!tgt || !(t.parts || []).length || t.k === 'spell' || !/weapon attack/i.test(t.m || '')) return;
  for (const x of extrasOf(monOf(A.t))) {
    const key = A.t.id + x.n;
    if (USED.has(key)) continue;
    const applies = x.when === 'sneak' ? /applies: /.test(sneak || '') && !/doesn/.test(sneak || '') : x.when === 'surprise' ? has(tgt, 'surprised') : x.when === 'ally' ? creatures().some((o) => o.id !== A.t.id && o.id !== tgt.id && o.lv === tgt.lv && (o.k === 'p') === (A.t.k === 'p') && awake(o) && gapFt(o, tgt, CELL) <= 5) : false;
    if (x.when === 'dive' && t.ranged) continue;
    const parts = [...t.parts, { ...x.dmg, type: t.parts[0].type }];
    if (applies) btns[0][1] = false;
    btns.push([`${crit ? 'Critical, ' : ''}${esc(x.n)} +${partSay({ ...x.dmg, type: '' }).trim()}`, applies, () => {
      USED.add(key);
      return hit({ ...t, parts }, { dice: parts.flatMap((p) => p.dice), bonus: parts.reduce((s, p) => s + p.bonus, 0), type: parts[0].type, parts });
    }]);
  }
}

// ---- somebody drops
/** Damage landed (hooks.landed). */
export function onLanded(t, dmg, roll) {
  if (!t || !(dmg > 0) || t.hp > 0) return;
  const m = t.k === 'p' ? null : monOf(t);
  const most = m && relentlessOf(m);
  if (most && dmg <= most) {
    const id = 'rc' + idOf('Relentless');
    const S = stateOf(t);
    if (!S.rs[id]) card(`${name(t)}: Relentless`, `It took ${dmg} (${most} or less): it can stay at 1 hit point, once a rest.`, [['Stay at 1', () => {
      stateOf(t).rs[id] = 1;
      if (game.tokById(t.id) && t.hp <= 0) api.healTok(t, 1, t, {});
    }], ['It drops', () => {}]]);
  }
  const gone = m && atZeroOf(m);
  if (gone) card(`${name(t)}: ${gone[0]}`, gone[1], [['OK', () => {}]]);
  // Rampage: on its own turn, with a melee attack
  const from = roll && roll.who && game.tokById(roll.who.id);
  const CB = game.CB;
  const its = !!from && from.k !== 'p' && !!CB && CB.on && CB.started && !!CB.ord[CB.pos] && CB.ord[CB.pos].id === from.id;
  const more = its && !/^[rs]$/.test(roll.how || '') && gapFt(from, t, CELL) <= 15 ? rampageOf(monOf(from)) : '';
  if (more) card(`${name(from)}: Rampage`, more, [[`Act as ${name(from)}`, () => {
    actAs(from.id, true);
    selectTab('b');
  }], skip]).classList.add('turn');
}

// ---- an attack back
function answer(t, foe, x, ft) {
  if (!canReact(t, stateOf(t).r) || !game.tokById(foe.id)) return;
  const A = actorOf(t);
  const L = A && A.aslots ? attacksReaching(A.aslots.a, ft, null).slice(0, 5) : [];
  if (!L.length) return;
  const go = (/** @type {{ id: string }} */ w) => () => {
    stateOf(t).r = 1;
    actAs(t.id, true);
    setTimeout(() => reactAttack(foe.id, { label: `${x.n}${x.adv ? ' (with advantage)' : ''}`, w: w.id, ft, adv: x.adv ? 1 : 0 }), 50);
  };
  card(`${name(t)}: ${x.n}`, `${name(foe)} ${x.when === 'hit' ? 'hit it' : `came within ${x.ft} ft`}. Attack with its reaction?`, [...L.map((w) => /** @type {[string, () => void]} */ ([w.n, go(w)])), skip]).classList.add('turn');
}
/** An attack hit this creature (dm-verdict.js). */
export function gotHit(t, from, melee) {
  const m = t.k === 'p' ? null : monOf(t);
  if (!m) return;
  // Displacement: gone from the hit until the end of its next turn
  if (has(t, 'displaced')) {
    const CB = game.CB;
    stateOf(t).rs.disp = CB && CB.ord[CB.pos] && CB.ord[CB.pos].id === t.id ? 2 : 1;
    api.setCond(t, 'displaced', 0, null);
  }
  const x = strikesBack(m);
  if (x && x.when === 'hit' && melee && from) answer(t, from, x, Math.max(5, gapFt(t, from, CELL)));
}
/** A creature moved on its level (hooks.moved): Deadly Reach. */
export function onMoved(t, was) {
  if (!t || !was || t.forced || has(t, 'dead') || !(game.CB && game.CB.on && game.CB.started)) return;
  for (const o of creatures()) {
    if (o === t || o.k === 'p' || o.lv !== t.lv || (t.k === 'p') === (o.k === 'p') || !awake(o)) continue;
    const x = strikesBack(monOf(o));
    if (x && x.when === 'near' && gapFt(o, t, CELL) <= x.ft && gapFt(o, { ...t, x: was.x, y: was.y }, CELL) > x.ft) answer(o, t, x, gapFt(o, t, CELL));
  }
}

// ---- turns
/** A turn starts; `prev`: whose has just ended. */
export function onTurn(t, prev) {
  USED.clear();
  for (const o of creatures()) {
    const m = o.k === 'p' ? null : monOf(o);
    if (!m) continue;
    if (moreReactions(m) === 'turn' && stateOf(o).r) stateOf(o).r = 0;
    if (!monsterHas(m, 'displacement')) continue;
    const S = stateOf(o).rs;
    if (prev && prev.id === o.id && S.disp) S.disp--;
    const on = !S.disp && awake(o);
    if (on !== has(o, 'displaced')) api.setCond(o, 'displaced', on ? 1 : 0, null);
  }
  if (!t || has(t, 'dead')) return;
  const thorns = t.k === 'p' ? null : thornsOf(monOf(t));
  const by = thorns && has(t, 'grappled') && t.gb ? game.tokById(t.gb) : null;
  if (thorns && by) card(`${name(t)}: ${thorns.n}`, `${name(by)} is grappling it: ${partSay(thorns.dmg)} damage.`, [['Roll', () => hurt(t, thorns.n, thorns.dmg, [by])], skip]).classList.add('turn');
  if (stateOf(t).rs.oa) stateOf(t).rs.oa = 0;
}

// ---- reactions beyond the usual one (a hydra's heads: opportunity attacks only)
/** May it make an opportunity attack? */
export const oaFree = (m) => {
  const S = stateOf(m);
  return canReact(m, S.r) || (canReact(m, 0) && moreReactions(monOf(m)) === 'heads' && (S.rs.oa || 0) < headsNow(m) - 1);
};
/** It takes one: its reaction, or one of its heads'. */
export function oaTaken(m) {
  const S = stateOf(m);
  if (S.r) S.rs.oa = (S.rs.oa || 0) + 1;
  else S.r = 1;
}

// ---- damage that heals it (a golem's Fire Absorption)
/** Damage it takes nothing from (dm-verdict.js, dm-play.js): the part that heals it. @param {{ type: string, n: number }[]} parts */
export function absorb(t, parts) {
  const type = t && t.k !== 'p' ? absorbs(monOf(t)) : '';
  const n = type ? parts.filter((p) => p.type === type).reduce((s, p) => s + p.n, 0) : 0;
  if (!(n > 0) || has(t, 'dead')) return;
  card(`${name(t)}: absorbs ${type}`, `It takes no ${type} damage and regains ${n} hit points instead.`, [[`Heal ${n}`, () => {
    api.healTok(t, n, t, {});
    log(t, [[name(t), 1], [` absorbs the ${type}`]]);
  }], skip]);
}
