// @ts-check
// Which reactions the DM table offers, and when. One check for all of them: the character can react (awake, its reaction
// free), can pay for it (a slot, a use, a die), is near enough, can see what it answers and has the weapon for it in hand.
// The offers themselves live in dm-prompts.js. What a slot answers is its trigger block (rules/blocks/index.js): a class or
// book feature's, or a reaction spell's (Hellish Rebuke). `ally`: also when it happens to a friend that near.
import { board, library, ui } from '../table-api.js';
import { seenByPlayers } from '../play/index.js';
import { sheetState, slotsLeft } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { canPay, readSheet, resourcesOf, supDie } from '../../rules/actions.js';
import { canReact, gapFt, sizeRank } from '../../rules/effects.js';
import { cameAlong, canSee, enemies, isHostile, reachOfCharacter } from '../../rules/combat/opportunity.js';
import { norm } from '../../rules/features.js';
import { CELL } from '../../stamps/art/index.js';
import { charOf } from './dm.js';
import { monOf } from './creature-facts.js';
import { B, BAR } from './bar-state.js';
import { actorOf, askOf, playerOf } from './dm-prompts.js';

const list = (v) => (Array.isArray(v) ? v : []);
const nameOf = (s) => String(s.n).replace(/^zzz_\s*/i, '').trim().toLowerCase();
/** Whether a creature of the DM's table sees another: `a` looks. */
export const sees = (a, b) => canSee(a, b, gapFt(a, b, CELL), a.k === 'p' || a.npc ? (charOf(a) || {}).senses : (monOf(a) || {}).se);

/** Can this character pay for a reaction now? (superiority dice, ki, a feature's own uses) */
function canPayRes(t, c, cost) {
  const used = sheetState(t.sh).rs || {};
  const pools = resourcesOf(c);
  return Object.entries(cost).every(([k, n]) => {
    const p = pools.find((r) => r.id === k);
    return !p || p.max - (used[k] || 0) >= n;
  });
}
/** A reaction spell it can still cast: its slot on their bar, or null. */
function readySpell(t, name) {
  const A = actorOf(t);
  const x = A && A.aslots && A.aslots.r.find((q) => q.k === 'spell' && q.n.toLowerCase() === name);
  if (!x) return null;
  const P = BAR.payInfo(A);
  return canPay(x, P).ok || (x.alt && Object.entries(x.alt).every(([k, n]) => (P.res[k] || 0) + n <= (P.max[k] || 0))) ? x : null;
}
/** Shield, known and with something left to cast it. */
export function hasShield(t) {
  const c = charOf(t);
  if (!c || !(c.spells || []).some((s) => nameOf(s) === 'shield')) return false;
  return !!readySpell(t, 'shield') || slotsLeft(c, sheetState(t.sh)).some((s) => s.used < s.n);
}
const cut = (s, n) => String(s).slice(0, n);
/**
 * Offer a character a reaction (Uncanny Dodge, Deflect Missiles, Shield, a trigger slot). `known`: whoever asks has looked
 * whether they have it. Returns the offer's id, or '' when there is nothing to offer.
 */
export function offer(t, kind, other, extra = {}, known = false, live = null) {
  const c = charOf(t);
  if (!c || (!playerOf(t) && t.k !== 'p')) return '';
  if (!extra.free && !canReact(t, sheetState(t.sh).r)) return '';
  if (kind === 'shield' && !hasShield(t)) return '';
  if (kind === 'uncanny' && other && !sees(t, other)) return '';
  const names = readSheet(c).acts.map((a) => norm(a.n));
  const want = { uncanny: 'uncanny dodge', deflect: 'deflect missiles' }[kind];
  // Uncanny Dodge and Deflect Missiles from the class slots' trigger blocks (a rogue 5+, a monk 3+, a Hunter 15+)
  if (!known && !(want && names.some((n) => n.startsWith(want))) && !((kind === 'uncanny' || kind === 'deflect') && CLS.read && CLS.read.reacts(c, kind))) return '';
  const unseen = other && other !== t && isHostile(other) && !seenByPlayers(other); // who did it stays the DM's
  return askOf(t, { t: 'prompt', kind, id: other && !unseen ? other.id : '', nm: other ? (unseen ? 'Something unseen' : cut(other.nm || 'A creature', 64)) : '', d: 0, ...extra }, { live });
}

/** The reactions a character has for a moment: its features' slots, and its reaction spells with a trigger. */
function answers(t, c, on) {
  const out = CLS.read ? CLS.read.reactsTo(c, on).slice() : [];
  for (const s of B.aslots ? B.aslots.values() : []) {
    const b = s.kind === 'spell' && s.when === 'reaction' && list(s.always).find((x) => x && x.b === 'trigger');
    if (!b || b.on !== on || on === 'spell cast' || !(c.spells || []).some((q) => nameOf(q) === String(s.name).toLowerCase())) continue; // (Counterspell: dm-counter.js)
    const x = readySpell(t, String(s.name).toLowerCase());
    if (x) out.push({ id: x.id, n: x.n, trig: on, spell: 1, trigFt: b.ft, trigAlly: b.ally, trigTypes: b.types, trigOf: b.of, trigHow: b.how, trigSize: b.size });
  }
  return out;
}
/**
 * Offer a character every reaction it has for this moment: an attack with it ('strike': Riposte, Sentinel, Brace), a damage
 * reduction ('reduce': Parry) or anything else ('slot'). `other`: who did it; `how`: how it was attacked (m, r, t, s);
 * `came`: the way (every square) of the one that may have come into `reach`, and whether nothing is between them there; `hurt`: the friend it happened to, when it wasn't them; `types`: the damage's types, for what answers damage before it lands.
 */
export function offerSlots(t, on, other, extra = {}, how = 'm', { hurt = null, types = null, live = null, came = null, reach = 5 } = {}) {
  const c = charOf(t);
  if (!c || (!playerOf(t) && t.k !== 'p') || !canReact(t, sheetState(t.sh).r)) return false;
  let any = false;
  for (const x of answers(t, c, on)) {
    if (x.halve || (x.reduce && on === 'ranged hit') || (x.trigHow === 'melee' && how !== 'm')) continue;
    if (hurt && !on.startsWith('ally') && !x.trigAlly) continue;
    if (!!x.trigTypes !== !!types || (types && !types.some((y) => String(x.trigTypes).includes(y)))) continue;
    // how near: to the one hurt when it helps them (yourself: always), else to whoever did it
    const helps = !x.wpn && (/^ally|^damaged$/.test(on) && (!!hurt || x.trigAlly));
    const from = helps ? hurt || t : other;
    if ((x.trigFt || x.wpn) && !from) continue;
    if (from && from !== t && x.trigFt && !came && gapFt(t, from, CELL) > x.trigFt) continue;
    if (x.wpn && !came && gapFt(t, other, CELL) > reachOfCharacter(c, sheetState(t.sh))) continue;
    // it came that near only now, somewhere along its way
    if (came && !cameAlong(t, other, came.each, x.trigFt || reach, CELL, { alt: board.V.diag === 'alt', clear: came.clear })) continue;
    if ((x.wpn || x.spell) && other && !sees(t, other)) continue;
    if (x.cost && !canPayRes(t, c, x.cost)) continue;
    if (x.trigSize === 'large' && other && sizeRank(other, library.srd) < 3) continue; // Giant Killer
    if (x.trigOf && !new RegExp(x.trigOf, 'i').test((monOf(hurt || other) || {}).t || '')) continue;
    const kind = x.wpn ? 'strike' : x.reduce ? 'reduce' : 'slot';
    const d = (x.ownRide && x.ownRide.sup) || (x.reduce && x.reduce.sup) ? supDie(c, sheetState(t.sh).rs.sup || 0) : 0;
    if (offer(t, kind, other, { ...extra, on, sid: cut(x.id, 40), sn: cut(x.n, 64), ...(d ? { d } : {}), ...(hurt ? { to: hurt.id, tn: cut(hurt.nm || 'someone', 64) } : {}), ...(types ? { ty: types.filter((y) => String(x.trigTypes).includes(y)).join(',') } : {}) }, true, live)) any = true;
  }
  return any;
}
/** The same moment, for everyone else on the party's side: something happened to a friend of theirs. */
export function offerAround(on, from, hurt, extra = {}, how = 'm', more = {}) {
  if (!hurt || isHostile(hurt) || (from && !enemies(from, hurt))) return false;
  let any = false;
  for (const t of board.V.tokens) {
    if (t.k !== 'p' || t.id === hurt.id || t.lv !== hurt.lv) continue;
    // ("ally damaged": what only helps somebody else)
    for (const x of on === 'damaged' ? [on, 'ally damaged'] : [on]) if (offerSlots(t, x, from, extra, how, { ...more, hurt })) any = true;
  }
  return any;
}
/** An enemy died: whoever has something for that (Soul Cage). */
export function offerDied(dead) {
  if (isHostile(dead)) for (const t of board.V.tokens) if (t.k === 'p' && t.lv === dead.lv) offerSlots(t, 'dies', dead);
}
/** An enemy starts a spell where they see it: Mage Slayer's attack, a feature that stops it. (The spell doesn't wait for these.) */
export function offerCast(me) {
  if (!isHostile(me) || !seenByPlayers(me)) return;
  for (const t of board.V.tokens) if (t.k === 'p' && t.lv === me.lv && sees(t, me)) offerSlots(t, 'spell cast', me);
}
/** Dropped to 0 hit points: a feature that keeps them up (no reaction; until they are up, or dead). */
export function offerDropped(t) {
  const c = charOf(t);
  if (!c || t.k !== 'p' || (t.hp || 0) > 0 || !CLS.read) return;
  for (const x of Object.values(CLS.read.bar(c)).flat()) {
    if (!x || x.trig !== 'drops' || (x.cost && !canPayRes(t, c, x.cost))) continue;
    offer(t, 'slot', t, { free: 1, on: 'drops', sid: cut(x.id, 40), sn: cut(x.n, 64) }, true, () => !(t.hp > 0));
  }
}
/** A downed character's turn starts: a death save pop-up (theirs, or the DM's when they have no screen). */
export function offerDeath(t) {
  const c = charOf(t);
  const ds = sheetState(t.sh).ds;
  if (!c || t.k !== 'p' || (t.hp || 0) > 0 || (t.cond || []).includes('dead') || ds[0] >= 3 || ds[1] >= 3) return false;
  askOf(t, { t: 'prompt', kind: 'death', id: t.id, nm: cut(t.nm || 'You', 64) });
  return true;
}
/** Commander's Strike: a player gave up an attack; their ally gets "attack with your reaction (+dN damage)". */
export function commander(me, ally) {
  const c = charOf(me);
  if (!charOf(ally)) return void ui.toast(`${ally.nm || 'That creature'} isn’t a player: Commander’s Strike is yours to run.`, true);
  if (!canReact(ally, sheetState(ally.sh).r)) return void ui.toast(`${ally.nm || 'They'} can’t react now: Commander’s Strike has nobody to attack.`, true);
  askOf(ally, { t: 'prompt', kind: 'commander', id: me.id, nm: cut(me.nm || 'An ally', 64), d: c ? supDie(c, Math.max(0, (sheetState(me.sh).rs.sup || 1) - 1)) : 8 });
}
