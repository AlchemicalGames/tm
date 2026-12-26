// The numbers behind effects that change rolls — Bless and Bane, Hunter's Mark
// and Hex, Rage, Dodge, Help, Shield, Shield of Faith, Mage Armor, Haste and Slow, Sneak Attack, Divine Smite, Lay on
// Hands — contested checks (grapple, shove, escape), healing (never above max HP; temporary HP don't stack), who gets an
// opportunity attack when a creature walks away, and which ongoing look a token shows for its conditions and markers.
// D&D 5E 2014, pure functions. Rules help, never enforce: the callers only offer and show.
import { diceList } from './blocks/dice.js';
import { autoFails, conditionDis } from './condition-rules.js';
import { fxRoll, fxAc, fits, fxOf, SKILL_AB as SAB } from './blocks/fx.js';

const has = (t, c) => !!(t && Array.isArray(t.cond) && t.cond.includes(c));
/** Dodge is lost while incapacitated or at speed 0. */
export const dodges = (t) => has(t, 'dodging') && !['incapacitated', 'grappled', 'restrained', 'paralyzed', 'stunned', 'petrified', 'unconscious'].some((c) => has(t, c));

/** Divine Smite dice: 2d8 + 1d8 per slot level above 1st (max 5d8), +1d8 against undead or fiends. */
export const smiteDice = (slot, fiendOrUndead) => Math.min(5, 1 + Math.max(1, slot)) + (fiendOrUndead ? 1 : 0);
// Rage's bonus, Sneak Attack's dice, the Lay on Hands pool and the inspiration die are in the class slots
// (slots/classes/*.slots.json, rules/class-read.js); rage and Reckless Attack act through their lasting effects (blocks/fx.js).

/**
 * Extra dice and modifiers on a d20 roll from what's on the roller (and the target): { bonus: [{ v, k }], dice: [{ n, k,
 * sign }], adv: [reasons], dis: [reasons], fail: the condition that fails this save without a roll }. kind: 'atk' | 'save' | 'check' | 'init'; ab: the ability ('str', 'dex'…) or
 * a skill; c: the character; off: it isn't its turn; about: what a save is against (saveAbout).
 */
export function rollMods(roller, kind, ab = '', target = null, aslot = null, c = null, off = false, about = '') {
  const out = { dice: [], adv: [], dis: conditionDis(roller, kind, SAB[ab] || ab) };
  const fail = kind === 'save' && autoFails(roller, ab);
  if (fail) out.fail = fail;
  if (has(roller, 'blessed') && (kind === 'atk' || kind === 'save')) out.dice.push({ n: 4, k: 'Bless', sign: 1 });
  if (has(roller, 'baned') && (kind === 'atk' || kind === 'save')) out.dice.push({ n: 4, k: 'Bane', sign: -1 });
  // Guidance (a d4 on one ability check) and Resistance (a d4 on one save), used up by that roll
  if (has(roller, 'guided') && kind === 'check') out.dice.push({ n: 4, k: 'Guidance', sign: 1, use: 'guided' });
  if (has(roller, 'resisted') && kind === 'save') out.dice.push({ n: 4, k: 'Resistance', sign: 1, use: 'resisted' });
  if (kind === 'atk' && has(roller, 'heated')) out.dis.push('heat metal'); // holding the red-hot object
  if (has(roller, 'hasted') && kind === 'save' && ab === 'dex') out.adv.push('haste');
  if (has(roller, 'slowed') && kind === 'save' && ab === 'dex') out.bonus = [...(out.bonus || []), { v: -2, k: 'Slow' }];
  if (kind === 'atk' && target && has(target, 'outlined')) out.adv.push('faerie fire');
  if (kind === 'atk' && target && has(target, 'distracted')) out.adv.push('distracted');
  if (kind === 'atk' && has(roller, 'feinting')) out.adv.push('feint');
  if (kind === 'atk' && has(roller, 'goaded') && target && target.id !== roller.gd) out.dis.push('goaded'); // only against others than the goader
  out.bonus = out.bonus || [];
  if (kind === 'atk' && has(roller, 'empowered') && roller.ew && roller.ew.hit && fits(roller.ew.what, { aslot })) out.bonus.push({ v: roller.ew.hit, k: String(roller.ew.n).slice(0, 30) }); // Elemental Weapon
  // What the creature's lasting effects do (blocks/fx.js: Dodge, Help, potions, any slot's buff block)
  const f = fxRoll(roller, kind, { ab: SAB[ab] ? SAB[ab] : ab, skill: SAB[ab] ? ab : '', aslot, c, target, off, about }); // c for bonuses by level
  out.adv.push(...f.adv);
  out.dis.push(...f.dis);
  out.bonus.push(...f.bonus);
  out.dice.push(...f.dice);
  out.used = f.use; // markers this roll uses up (Help)
  if (f.rr) out.rr = f.rr;
  if (f.mn) out.mn = f.mn;
  if (f.tri) out.tri = 1;
  return out;
}
/** What a save is against, for the effects that only help against some: 'spells', 'poison', the conditions it brings, keeping concentration,
 *  'only you' (`alone`: it targets one creature, with no area)… */
export const saveAbout = ({ spell = false, type = '', conds = /** @type {string[]} */ ([]), why = '', alone = false }) => [/: concentration$/.test(why) ? 'concentration' : '', alone ? 'only you' : '', spell ? 'spells' : '', type === 'poison' || conds.includes('poisoned') ? 'poison' : '', /\bbreath\b/i.test(why) ? 'dragon breath weapons' : '', ...conds].filter(Boolean).join(',').slice(0, 80);
/** The armour class of the other shape a character has now (`shp`: Wild Shape, Polymorph), in the fields of acNow (gear.js). */
export const shapeAc = (t) => (t && t.shp ? { ac: t.shp.ac, how: t.shp.n, slow: false, lower: false } : {});
/** AC changes on top of the armour: { v, why }: Shield +5, Shield of Faith +2, Haste +2, Slow −2, Evasive Footwork. `gear`, `aslot`, `by`: blocks/fx.js fxAc. */
export function acMods(t, footwork = 0, gear = null, aslot = null, by = '') {
  let v = 0;
  const why = [];
  if (has(t, 'shielded')) (v += 5, why.push('Shield +5'));
  if (has(t, 'sfaith')) (v += 2, why.push('Shield of Faith +2'));
  if (has(t, 'hasted')) (v += 2, why.push('Haste +2'));
  if (has(t, 'slowed')) (v -= 2, why.push('Slow −2'));
  if (footwork) (v += footwork, why.push(`Evasive Footwork +${footwork}`));
  const f = fxAc(t, gear, aslot, by); // lasting effects' AC blocks
  if (f.v) (v += f.v, why.push(...f.why));
  return { v, why, ...(f.min ? { min: f.min } : {}), ...(f.base ? { base: f.base } : {}) };
}
/** Advantage (1) or disadvantage (-1) on this creature's initiative, from its lasting effects and passive features. */
export function initEdge(t, c = null) {
  const m = rollMods(t, 'init', 'dex', null, null, c);
  return m.adv.length && !m.dis.length ? 1 : m.dis.length && !m.adv.length ? -1 : 0;
}
/** An AC with those changes on it: never under a marker's own lowest (Barkskin's 16). */
export const acWith = (ac, m) => Math.max(Math.max(ac, m.base || 0) + m.v, m.min || 0);
/** Extra damage dice the attacker adds against this target: Hunter's Mark (weapon attacks), Hex (any attack), a curse of its own
 *  (a marker holding a damage.rider block). `ty`: a type of their own; with none they are the attack's. */
export function markDice(attacker, target, aslot = null) {
  const out = [];
  if (!target || !attacker) return out;
  // { marked: casterId, hexed: casterId }; mkBy (mk is the look key on a player's copy; old saves had mk)
  const by = target.mkBy || (target.mk && typeof target.mk === 'object' ? target.mk : {});
  if (has(target, 'marked') && !(aslot && (aslot.k === 'spell' || aslot.spellAtk)) && (!by.marked || by.marked === attacker.id)) out.push({ n: 6, k: "Hunter's Mark" });
  if (has(target, 'hexed') && (!by.hexed || by.hexed === attacker.id)) out.push({ n: 6, k: 'Hex', ty: 'necrotic' });
  for (const c of target.cond || []) {
    const e = by[c] === attacker.id && fxOf(c);
    for (const b of (e && e.has) || []) if (b && b.b === 'damage.rider') out.push(...(diceList(b.dice) || []).map((n) => ({ n, k: e.n, ...(b.type ? { ty: b.type } : {}) })));
  }
  return out;
}

/** A contested check (grapple, shove, escape): the higher total wins, a tie goes to the defender. */
export const contestWinner = (attacker, defender) => (attacker > defender ? 'attacker' : 'defender');
/** Sizes in order; a grapple or shove target more than one size larger gets a warning (not a block). */
export const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];
/** A token's size rank (0 tiny … 5 gargantuan): its monster's size letter, else its footprint (srd: the SRD data). */
export function sizeRank(t, srd) {
  const z = t.mon && srd && srd.m && srd.m[t.mon] && srd.m[t.mon].z;
  const at = z ? 'TSMLHG'.indexOf(z) : -1;
  if (at >= 0) return Math.max(0, at - (t.spl || 0)); // a pudding that split is a size smaller each time
  const sz = t.sz || 1;
  return sz >= 4 ? 5 : sz >= 3 ? 4 : sz >= 2 ? 3 : sz < 1 ? 0 : 2;
}
/** Dragging a grappled creature halves the grappler's speed, unless it is two or more sizes smaller (5e). */
export const dragHalves = (t, g, srd) => sizeRank(g, srd) > sizeRank(t, srd) - 2;
export function sizeWarning(a, b) {
  const i = SIZES.indexOf(String(a || 'medium').toLowerCase());
  const j = SIZES.indexOf(String(b || 'medium').toLowerCase());
  return i >= 0 && j >= 0 && j > i + 1 ? 'The target is more than one size larger: the rules don’t allow it (the DM decides).' : '';
}
/** The better of Athletics and Acrobatics for a defender: { k: 'athletics' | 'acrobatics', v }. */
export const betterEscape = (ath, acr) => (acr > ath ? { k: 'acrobatics', v: acr } : { k: 'athletics', v: ath });
/** Where a shove pushes: 5 ft (one square) straight away from the shover, as a grid step { dx, dy } in squares. */
export function pushStep(from, to, squares = 1) {
  const ax = to.x - from.x;
  const ay = to.y - from.y;
  const L = Math.max(Math.abs(ax), Math.abs(ay)) || 1;
  return { dx: Math.round(ax / L) * squares, dy: Math.round(ay / L) * squares };
}

/** Creatures that ignore Cure Wounds, Healing Word and their Mass versions. */
export const noHealFrom = (spell, type) => /cure wounds|healing word/i.test(spell || '') && /undead|construct/i.test(type || '') ? 'Undead and constructs aren’t healed by this spell.' : '';

/** A monster's reach from its stat block: the longest melee reach in its actions (5 ft by default). */
export function reachOfMonster(m) {
  let r = 5;
  for (const [, text] of (m && m.ac2) || []) {
    const x = /reach (\d+)\s*ft/i.exec(text || '');
    if (x && /melee/i.test(text)) r = Math.max(r, +x[1]);
  }
  return r;
}
/** Slowed by the spell, a golem or a dragon's breath: no reactions, one attack a turn, an action or a bonus action. */
export const slowedDown = (t) => has(t, 'slowed') || has(t, 'sluggish');
/** Can this creature make an opportunity attack now? (its reaction free, not incapacitated, not dead) */
export const canReact = (t, usedReaction) => !usedReaction && !slowedDown(t) && !['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'surprised', 'dead'].some((c) => has(t, c)) && !(t.hpMax > 0 && t.hp <= 0);
/** Feet between two tokens' edges on the grid (5-ft squares, diagonals 5 ft; sizes count), 0 when adjacent squares touch. */
export function gapFt(a, b, cell) {
  const ra = ((a.sz || 1) * cell) / 2;
  const rb = ((b.sz || 1) * cell) / 2;
  const dx = Math.max(0, Math.abs(a.x - b.x) - ra - rb);
  const dy = Math.max(0, Math.abs(a.y - b.y) - ra - rb);
  return (Math.round(Math.max(dx, dy) / cell) + 1) * 5;
}
/**
 * Item 4 / 21: the enemies whose reach a move leaves. `path`: the points the mover passes ([{x, y}], the start first),
 * `enemies`: [{ t, reach (ft), canSee, open(point): no wall between }]. A move leaves an enemy's reach when a point is inside it and a later one isn't.
 * No one when the mover took Disengage (or is moved by someone else: shove, teleport).
 */
export function leavesReach(mover, path, enemies, cell, { disengaged = false, forced = false } = {}) {
  if (disengaged || forced || !path || path.length < 2) return [];
  const out = [];
  for (const e of enemies) {
    if (!e || !e.t || e.t.id === mover.id || e.canSee === false) continue;
    let inside = false;
    let last = null;
    for (const p of path) {
      const here = gapFt({ ...mover, x: p.x, y: p.y }, e.t, cell) <= e.reach;
      if (inside && !here && (!e.open || e.open(last))) {
        out.push(e.t);
        break;
      }
      inside = here;
      last = p;
    }
  }
  return out;
}

/**
 * Item 15: the ongoing looks a token shows, from its conditions and markers, in the order they stack (most important
 * first, at most `max`). Each is a key the animation layer draws.
 */
export const LOOKS = {
  raging: 'rage', concentrating: 'conc', prone: 'prone', paralyzed: 'frozen', stunned: 'static', restrained: 'chains', grappled: 'chains',
  blinded: 'dark', frightened: 'shake', charmed: 'hearts', poisoned: 'bubbles', invisible: 'shimmer', unconscious: 'grey', incapacitated: 'grey',
  blessed: 'gold', baned: 'wisps', shielded: 'shield', sfaith: 'shield', marmor: 'shield', hasted: 'streaks', slowed: 'ripple',
  marked: 'mark', hexed: 'mark', outlined: 'outline', dodging: 'after', hidden: 'hidden', inspired: 'note', helped: 'gold', heroic: 'gold', aided: 'gold', warded: 'shield', sanct: 'gold', bark: 'shield', dward: 'gold',
};
export function looksOf(t, max = 3) {
  const out = [];
  for (const c of (t && t.cond) || []) {
    const k = LOOKS[c];
    if (k && !out.includes(k)) out.push(k);
  }
  return out.slice(0, max);
}
/** The grid squares a creature takes up ("x,y" keys): one for Medium and smaller, 2×2 Large, 3×3 Huge… */
export function squaresOf(t, cell) {
  const n = Math.max(1, Math.round(t.sz || 1));
  const x0 = Math.floor((t.x - (n * cell) / 2) / cell + 0.01);
  const y0 = Math.floor((t.y - (n * cell) / 2) / cell + 0.01);
  const out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push(x0 + i + ',' + (y0 + j));
  return out;
}
/**
 * Hunter's Mark and Hex move to a new creature (a bonus action, no slot) once the one carrying the mark
 * drops to 0 HP (or is gone), while the caster still concentrates on the spell. buff: 'marked' | 'hexed'.
 */
export function markCanMove(caster, tokens, buff, spell) {
  if (!caster || String(caster.ccSp || '').toLowerCase() !== String(spell || '').toLowerCase()) return false;
  const owner = (x) => { const by = x.mkBy || (x.mk && typeof x.mk === 'object' ? x.mk : {}); return by[buff] === caster.id; };
  const down = (x) => has(x, 'dead') || (x.hpMax > 0 && !(x.hp > 0));
  return !(tokens || []).some((x) => has(x, buff) && owner(x) && !down(x));
}
