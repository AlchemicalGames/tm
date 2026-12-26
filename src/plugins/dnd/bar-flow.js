// @ts-check
// what a click on an Action bar slot does: an attack waits for
// the DM's verdict, then Roll damage (with maneuvers, Sneak Attack, Divine Smite or an armed smite spell on a hit); a
// spell places its area (players with the remote spell tool, the DM with his own — item 19 step 4), picks one or several
// targets (item 19 step 3), asks which slot when more than one level is free (step 6), rolls its darts or its damage
// for a save (step 2), heals, gives temporary HP, puts its marker on (Bless, Shield of Faith, Haste…: item 13) or a
// condition that needs no save (Invisibility, Sleep…); anything the game has no mechanic for still spends what it costs
// and is announced and logged (item 14). The same flow runs for a player, for the DM acting as anyone (item 17) and for
// a monster on its turn, so they can't drift.
import { creatures } from './creatures.js';
import { game, board, ui, library } from '../table-api.js';
import { PL, loadLive, nudges } from '../play/index.js';
import { resourcesOf, canPay, attackMods, edgeOf, feetBetween, supDie, KINDS } from '../../rules/actions.js';
import { parseDamage, slotsLeft, mod } from '../../rules/character.js';
import { scaledDamage, scaledHeal, stepAt, targetsAt, cantripTier, scaledSmite } from '../../rules/targeting.js';
import { rollMods, markDice, smiteDice, gapFt } from '../../rules/effects.js';
import { CLS } from '../../rules/blocks/cls.js';
import { fxDamage, fxFullHeal, fxSpent, fits, slipsFromStruck } from '../../rules/blocks/fx.js';
import { chosen } from '../../rules/blocks/choice.js';
import { characterHas, monsterHas, wardedFrom } from '../../rules/combat/features.js';
import { sourceTag } from '../../rules/combat/source.js';
import { typedRoll } from '../../rules/combat/parts.js';
import { outOfIt } from '../../rules/combat/read.js';
import { CELL } from '../../stamps/art/index.js';
import { startAim, cancelAim, aiming } from './aim.js';
import { B, DM, BAR, nm, fxOf, howOf, ORD, aboutFoe, strike } from './bar-state.js';
// the rarer flows (contests, potions, slot levels, areas, Metamagic…) load on first use: a player's first download stays in budget
const more = (f) => void import('./bar-more.js').then(f);
import { useObject, useItem, readyPick, ammo, magicAmmo, threw } from './bar-items.js';
import { allThrown, staysThrown } from '../../rules/thrown.js';
import { esc } from '../../ui/html.js';

// ---- rolling: a player's own roll, or the DM's (a monster's, or a character he acts for, shown as theirs)
export async function roll(A, req) {
  const live = await loadLive();
  if (B.role === 'dm') return live.dm.dmRoll({ ...req, next: 1, who: A.t.id, label: A.kind === 'pc' ? `${req.label} (by DM)`.slice(0, 80) : req.label });
  return live.playerRoll(req);
}
/** Bless, Bane, Help, Faerie Fire, Rage on Strength, Dodge on Dexterity saves… on a d20 request (item 13). `edge`: an
 *  attack's own reasons for advantage and disadvantage (attackEdge), counted together with these; an `adv` already in
 *  the request was picked by hand and stays. `about`: what a save is against (rules/effects.js saveAbout).
 *  @returns {any} the request to roll */
export function withMods(A, { edge = null, about = '', ...req }, kind, ab = '', target = null, aslot = null) {
  const m = rollMods(A.t, kind, ab, target, aslot, A.c, offTurn(A), about);
  if (kind === 'check' && ab === 'stealth' && A.ac && A.ac.stealth) m.dis.push('armour'); // noisy armour
  const dice = req.dice.slice();
  const neg = [];
  for (const d of m.dice) {
    dice.push(d.n);
    if (d.sign < 0) neg.push(dice.length - 1);
  }
  const adv = req.adv || edgeOf([...(edge ? edge.plus : []), ...m.adv], [...(edge ? edge.minus : []), ...m.dis]).adv;
  const tags = m.dice.map((d) => d.k);
  for (const d of m.dice) if (d.use) cond(A, A.t, d.use, 0); // Guidance / Resistance are used up by this roll
  for (const u of m.used || []) cond(A, A.t, u, 0); // a lasting effect that ends when used (Help)
  return { ...req, dice, ...(neg.length ? { neg } : {}), bonus: [...(req.bonus || []), ...m.bonus].slice(0, 6), adv, label: tags.length ? `${req.label} + ${tags.join(', ')}`.slice(0, 80) : req.label, ...(m.rr ? { rr: m.rr } : {}), ...(m.mn ? { mn: m.mn } : {}), ...(m.tri && adv === 1 ? { tri: 1 } : {}) };
}
/** In a fight, and it's somebody else's turn (an opportunity attack doesn't get Reckless Attack's advantage). */
const offTurn = (A) => {
  const { CB } = game;
  const cur = CB && CB.started && CB.ord && CB.ord[CB.pos];
  return !!cur && cur.id !== A.t.id;
};
export const isFoe = (A) => (t) => (A.kind === 'pc' ? t.k !== 'p' : t.k === 'p');
// the two sides of a fight: the party, and its enemies (an NPC is on neither)
const allied = (a, b) => a.k !== 'n' && b.k !== 'n' && (a.k === 'p') === (b.k === 'p');
const opposed = (a, b) => a.k !== 'n' && b.k !== 'n' && (a.k === 'p') !== (b.k === 'p');
// a ranged attacker has disadvantage with an enemy next to it that can act
export function withNear(t) {
  const near = creatures().some((o) => o.id !== t.id && o.lv === t.lv && opposed(o, t) && !outOfIt(o) && Math.max(Math.abs(o.x - t.x), Math.abs(o.y - t.y)) <= CELL * 1.05 * ((o.sz || 1) + (t.sz || 1)) / 2 + 2 && (game.tokPlayers ? game.tokPlayers(o) || B.role === 'dm' : true));
  return { ...t, near };
}
/** the superiority die just spent (the bigger ones go first). */
const spentSup = (A) => supDie(A.c, Math.max(0, ((A.st.sh.rs || {}).sup || 1) - 1)) || 8;
// a spell attack is melee or ranged as the spell says (a Spiritual Weapon strikes from afar in melee), else by its range
const atkSlot = (t) => (t.spellAtk && t.ranged === undefined ? { ...t, ranged: t.info && /^[mr]$/.test(t.info.atk) ? t.info.atk === 'r' : (t.rng || 5) > 5 } : t);
const statBlock = (A) => (A.kind === 'mon' && A.t.mon && library.srd && library.srd.m[A.t.mon]) || null;
/** The lowest d20 that is a critical hit with this attack: the weapon's or spell's own, or a Champion's with any weapon. */
const critOn = (A, t) => Math.min(t.critOn || (t.info && t.info.critOn) || 20, t.k === 'atk' && !t.spellAtk && A.kind === 'pc' && A.c && CLS.read ? CLS.read.critOn(A.c) : 20);
/** What its damage comes from, for the target's defences: { src } for the roll, or nothing for a plain weapon. */
function srcOf(A, t) {
  const tag = sourceTag(t, monsterHas(statBlock(A), 'magic-weapons') || (A.t.cond || []).some((c) => c === 'sacredw' || (t.k === 'atk' && c.startsWith('mweapon'))) || (!!(t.unarmed || t.unarmedStrike || t.flurry) && A.kind === 'pc' && characterHas(A.c, 'ki-empowered-strikes')));
  return tag ? { src: tag } : {};
}
// Pack Tactics — advantage when one of its allies (not incapacitated) is within 5 ft of the target
function packTactics(A, target) {
  if (!target || !monsterHas(statBlock(A), 'pack-tactics')) return false;
  return creatures().some((o) => o.id !== A.t.id && o.id !== target.id && o.lv === target.lv && allied(o, A.t) && !outOfIt(o) && gapFt(o, target, CELL) <= 5);
}
/** Every reason an attack has advantage or disadvantage before its lasting effects: conditions, range, Pack Tactics. */
/** Blood Frenzy: the target has lost some hit points (only the DM's page knows). */
const frenzied = (A, o) => !!o && o.hpMax > 0 && o.hp < o.hpMax && monsterHas(statBlock(A), 'blood-frenzy');
/** Sunlight Sensitivity, on the surface by day (the DM's pick while aiming overrides it). */
const inSun = (A) => !!DM.sunlit && monsterHas(statBlock(A), 'sunlight') && DM.sunlit(A.t);
const attackEdge = (A, target, t, ft) => attackMods({ ...withNear(A.t), steady: A.kind === 'pc' && A.c && CLS.read ? CLS.read.steady(A.c) : null, pack: packTactics(A, target), warded: wardedFrom(statBlock(A)), frenzy: frenzied(A, target), sun: inSun(A), ambush: A.kind === 'mon' && monsterHas(statBlock(A), 'assassinate') && /not acted/.test(aboutFoe(target)) }, target, atkSlot(t), ft);
/** The weapon as it is used: thrown (picked, or too far to reach) it makes a ranged attack, so Rage, Reckless Attack and smites don't count. */
const asThrown = (t, ft, tog = null) => (!t.ammo && !t.ranged && ((tog && tog.thrown) || (t.lng && /thrown|melee or ranged/i.test((t.m || '') + ' ' + (t.props || '')) && ft > 5)) ? { ...t, ranged: true } : t);
/** What the aim's label says: those, and the lasting effects withMods will count (Faerie Fire, Heat Metal, Reckless…). */
function aimEdge(A, target, t0, ft) {
  const t = asThrown(t0, ft);
  const e = attackEdge(A, target, t, ft);
  const m = rollMods(A.t, 'atk', '', target, t, A.c, offTurn(A), aboutFoe(target));
  return { ...edgeOf([...e.plus, ...m.adv], [...e.minus, ...m.dis]), crit: e.crit };
}

/** The choice a spell or feature asks for (which damage type, which condition), then `then(t)` with it made. */
function choosing(A, t, then) {
  const go = (i) => {
    const info = chosen(t.info, i);
    return then({ ...t, info, ...(info.dmg && info.dmg.type && !t.info.dmg.type ? { dmgText: `${t.dmgText || ''} ${info.dmg.type}` } : {}) });
  };
  if (PL.lab) return go(0);
  return showNext(A, `${esc(t.n)}:`, [...t.info.pick.map((o, i) => [esc(cap(o.n)), i === 0, () => go(i)]), ['Cancel', false, () => {}]]);
}
/** Take Cover: the DM says how much (dm-cover.js on their table). */
function takeCover(A) {
  if (B.role !== 'player') return void (DM.takeCover && DM.takeCover(A.t));
  B.toDm({ t: 'act', k: 'cover' });
  ui.toast('Taking cover: the DM is choosing how much.', true);
}
/** A slot was clicked. `tab` 'a' | 'b' | 'r' | 'l' (a monster's legendary action). */
export function use(A, t, tab, slot = 0) {
  hideNext();
  if ((t.refs || t.picks) && DM.pickOne) return DM.pickOne(A, t, tab); // one of its other actions, a ray, a roar (bar-mon.js)
  // a choice first: Step of the Wind (Dash or Disengage), Search (Perception or Investigation)
  // Cunning Action — one slot, three choices
  // choose blocks — Ready (which action) and Use an item (which one); the readied action, on its trigger
  if (t.pick === 'action tab') return readyPick(A, t, tab);
  if (t.pick === 'items') return useObject(A, t, tab, (...a) => more((m) => m.potion(...a)));
  if (t.pick === 'cover') return takeCover(A);
  if (t.itemId) return useItem(A, t);
  if (t.inv === 'readied') { // spent when it is really used (action-bar.js spend): an aim called off keeps it
    const x = A.st.sh.rd && ['a', 'b', 'r'].flatMap((k) => A.aslots[k] || []).find((y) => y.id === A.st.sh.rd);
    if (x) return use(A, { ...x, readied: 1 }, 'r');
  }
  // a class slot's choices (Cunning Action, Step of the Wind, Fast Hands…): an action's rules, or a marker
  if (t.choose) return showNext(A, `${esc(t.n)}:`, t.choose.map(([n, o], i) => [n, i === 0, () => (o.pick ? use(A, { ...t, ...o, choose: null, cost: null }, tab) : act(A, { ...t, ...o, choose: null }, tab, null))]));
  // a spell's own choice (which curse, which damage type), asked before anything is spent; the Lab takes the first
  if (t.info && t.info.pick) return choosing(A, t, (x) => use(A, x, tab, slot));
  // Metamagic first (a sorcerer with options and points left), then the spell as changed
  if (t.k === 'spell' && A.kind === 'pc' && !t.meta && CLS.read && CLS.read.metas(A.c).length) return more((m) => m.metamagic(A, t, tab, slot) || use(A, { ...t, meta: 'none' }, tab, slot));
  if (t.over) return more((m) => m.arm(A, t)); // Overchannel: ready for the next spell
  if (B.over === A.t.id && t.k === 'spell') t = most(t, slot);
  if (t.k === 'spell' && t.info && t.info.atk === 'w') return more((m) => m.withWeapon(A, t, tab)); // Booming Blade: with a weapon you hold
  if (t.recover) return more((m) => m.recover(A, t, tab));
  if (t.flex) return more((m) => m.flexible(A, t, tab));
  if (t.chk2) return showNext(A, `${esc(t.n)}:`, [[cap(t.chk), true, () => act(A, { ...t, chk2: '' }, tab, null)], [cap(t.chk2), false, () => act(A, { ...t, chk: t.chk2, chk2: '' }, tab, null)]]);
  if (t.multi && t.id === 'multi' && t.chain && t.chain.length && DM.multiattack) return DM.multiattack(A, t); // bar-mon.js (DM table only)
  // item 19 step 6: more than one slot level free and the spell does more when cast higher → which slot?
  if (t.cost && t.cost.slot && t.info && t.info.up && !slot && A.kind === 'pc') {
    const levels = [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.lvl >= t.cost.slot && s.used < s.n).map((s) => s.lvl))];
    if (levels.length > 1) return more((m) => m.chooseSlot(A, t, levels, (L) => use(A, t, tab, L)));
  }
  // the extra dice of a higher slot, when they can be either of its types (Flame Strike)
  if (t.info && t.info.up && t.info.up.either && t.info.dmg.more && t.info.upOn === undefined && slot > t.lv && !PL.lab) return showNext(A, `${esc(t.n)}: the extra dice?`, [t.info.dmg, ...t.info.dmg.more].map((p, i) => [esc(cap(p.type)), i === 0, () => use(A, { ...t, info: { ...t.info, upOn: i } }, tab, slot)]));
  if (A.kind === 'mon' && !slot && DM.msSlot && DM.msSlot(A, t, tab)) return; // which of its slots (bar-mon.js)
  const at = slot || (t.cost && t.cost.slot) || (t.again && t.lv) || 0; // used again: at the slot it was cast with
  // a spell whose cast only makes it ready (Flame Blade, Crown of Stars): nothing to aim at yet
  if (only(t) && t.aim !== 'point') return act(A, t, tab, null, { slot: at });
  if (t.to) { // it goes on at the creature it was cast on (Witch Bolt)
    const x = game.tokById(t.to);
    if (!x) return void ui.toast(`${t.n}: its target is gone.`, true);
    return act(A, t, tab, { t: x }, { slot: at });
  }
  if (t.aim === 'area') return more((m) => m.placeArea(A, t, tab, at));
  // a maneuver that rides on a hit (Trip, Pushing…), Sneak Attack, Divine Smite: offered at their moment
  if (t.when === 'hit' || t.when === 'atk') {
    B.queued = t;
    ui.toast(`${t.n}: it’s offered ${t.when === 'hit' ? 'after the DM says Hit' : 'while the DM decides your attack'}.`, true);
    return;
  }
  if (t.aim) {
    B.armed = t;
    BAR.redraw();
    const count = t.flurry ? 1 : targetsAt(t.info || { multi: t.multi, lvl: t.lv }, at); // Cause Fear's extra creatures
    startAim({ // (Help: an ally, or an enemy to distract)
      from: (t.swFrom && game.tokById(t.swFrom)) || (t.pxFrom && { ...A.t, sz: 1, x: t.pxFrom.x, y: t.pxFrom.y }) || A.t, aslot: t.give === 'helped' ? { ...t, aim: 'any' } : t, colour: KINDS[t.k].c, title: B.role === 'dm' ? A.t.nm : '', isFoe: isFoe(A), count, again: !!(t.multi && t.multi.again), near: (t.multi && t.multi.near) || 0,
      ...(B.role === 'player' && !t.contest && !t.give && t.aim !== 'ally' ? { blind: (spot, then) => more((m) => m.askSpot(t, spot, then)), nobody: () => (B.armed = null, more((m) => m.missedAir(A, t, tab, at))) } : {}),
      // spell attacks get the same advantage, disadvantage and automatic criticals as weapons
      mods: (t.hit !== undefined && t.hit !== null) || t.spellAtk ? (target, ft) => aimEdge(A, target, t, ft) : null,
      label: () => (t.hit !== undefined && t.hit !== null ? ` · ${t.hit >= 0 ? '+' : ''}${t.hit} to hit` : t.spellAtk && A.c && A.c.sc ? ` · +${A.c.sc.atk} to hit` : t.atkBonus ? ` · +${t.atkBonus} to hit` : ''),
      // the weapon's choices (two hands, throw), remembered per weapon
      toggles: choicesOf(A, t),
      togSet: (L) => { B.tog = B.tog || {}; for (const g of L) B.tog[t.n + ':' + g.label] = !!g.on; },
      pick: (p, all) => {
        B.armed = null;
        if (all && all.length > 1) return more((m) => m.castMany(A, t, tab, all, at));
        if (only(t) && p.t) return act(A, t, tab, null, { slot: at, x: p.t.x + CELL, y: p.t.y }); // beside it: it attacks later
        act(A, t, tab, p, { slot: at, ...(p.t ? {} : { x: p.x, y: p.y }) });
      },
      cancel: () => {
        B.armed = null;
        BAR.redraw();
      },
    });
    return;
  }
  act(A, t, tab, null, { slot: at });
}
/** The spell with its damage at the most (Overchannel armed), when it is one of 1st to 5th level that does damage. */
const most = (t, slot) => {
  const L = slot || t.lv || 0;
  return { ...t, mx: L >= 1 && L <= (B.overTo || 5) && !t.again && t.info && t.info.dmg ? 1 : 0 };
};
/** The DM's own bar: a character may stop this spell as it is cast (dm-counter.js). True when it was: the slot is spent, nothing happens. */
export async function countered(A, t, tab, slot) {
  const w = B.role === 'dm' && t.k === 'spell' && DM.counter && DM.counter(A.t, t, slot);
  if (!w || (await w)) return false;
  spend(A, t, tab, slot);
  hideNext();
  B.queue = [];
  return true;
}
/** A plea that has to come at or under the level (Divine Intervention): when it did, it is days before the next one. */
function answered(A, t, total) {
  const { res, days, lvl } = t.wait;
  const yes = total <= lvl || lvl >= 20;
  if (yes) patch(A, (sh) => { sh.dy = { ...(sh.dy || {}), [res]: days }; });
  logUse(A, yes ? `${t.n}: answered! Not again for ${days} days` : `${t.n}: no answer this time`);
}
/** The choices beside the aim (two hands, throw, a magic arrow), as they were last left. */
function choicesOf(A, t) {
  const L = [...(t.tog || []), ...magicAmmo(A, t)];
  return L.length ? L.map((g) => ({ ...g, on: !!((B.tog && B.tog[t.n + ':' + g.label]) ?? g.on) })) : null;
}
/** The cast itself does nothing but make it ready to use. */
const only = (t) => !!(t.k === 'spell' && !t.again && t.info && t.info.again && t.info.again.only);
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

/** Start what's next in the queue (the next attack of a Multiattack, the next ray), or nothing. */
export function nextQueued() {
  const f = B.queue.shift();
  if (f) setTimeout(f, 300);
}

export async function act(A, t0, tab, pick, extraIn = {}) {
  if (t0.info && t0.info.pick) return choosing(A, t0, (x) => act(A, x, tab, pick, extraIn)); // from a reaction's prompt
  let t = t0;
  let extra = extraIn;
  const tgt = pick && pick.t;
  const to = tgt ? { to: tgt.id } : {};
  const what = tgt ? `${t.n} vs ${nm(tgt)}` : t.n;
  if (!extra.free && !extra.sanct && (await countered(A, t, tab, extra.slot))) return;
  // Sanctuary: a Wisdom save before an attack or a harmful spell, or another target (bar-more.js asks)
  if (tgt && !extra.sanct && (tgt.cond || []).includes('sanct') && isFoe(A)(tgt) && (t.contest || t.spellAtk || t.atk || t.save || (t.hit !== undefined && t.hit !== null) || (t.info && (t.info.save || t.info.dmg)))) return more((m) => m.sanctuary(A, t, tab, pick, extra));
  if (t.contest) return more((m) => m.contest(A, t, tab, tgt));
  // a check: Hide, Search
  if (t.chk) {
    const b = A.kind === 'pc' ? (A.c && A.c.sk ? A.c.sk[t.chk] || 0 : 0) : t.bon || 0;
    spend(A, t, tab);
    const req = withMods(A, { dice: [20], bonus: b ? [{ v: b, k: cap(t.chk) }] : [], label: what, ...to }, 'check', t.chk);
    if (t.chk === 'perception' && A.kind === 'mon') {
      const keen = monsterHas(statBlock(A), 'keen-senses');
      const sun = inSun(A);
      if (keen !== sun && !req.adv) Object.assign(req, { adv: keen ? 1 : -1, label: `${what} (${keen ? 'keen senses' : 'sunlight'})` });
    }
    if (t.self === 'hidden') req.label = `${what}: Stealth (the DM decides)`;
    roll(A, req).then((r) => inspireCheck(A, r, what));
    if ((A.t.cond || []).includes('helped')) cond(A, A.t, 'helped', 0); // Help on a check is used up
    if (t.self) cond(A, A.t, t.self, 1);
    log(A, t, tgt);
    return;
  }
  // an attack: d20 + to hit, with advantage or disadvantage from the conditions and range; then the DM decides
  const atkV = t.spellAtk ? (A.c && A.c.sc && A.c.sc.atk) || t.atkBonus || 0 : t.hit;
  if (((t.hit !== undefined && t.hit !== null) || t.spellAtk) && tgt) {
    const thrown = !t.ammo && !!((t.ranged && /thrown/i.test(t.props || '')) || (pick && pick.tog && pick.tog.thrown) || (t.lng && /thrown|melee or ranged/i.test((t.m || '') + ' ' + (t.props || '')) && pick && pick.ft > 5));
    const away = A.kind === 'pc' && A.fighting && !extra.free && staysThrown(t); // a weapon that leaves the hand when it is thrown
    if (away && allThrown(A.c, A.st.sh, t.n)) return void ui.toast(`${t.n}: it’s lying where it was thrown. Click it to pick it up.`, true);
    if (pick && pick.tog && pick.tog.ammo) t = { ...t, mg: 1, shot: pick.tog.ammo }; // a magic arrow
    // with Ammo depletion on and no arrows left, the weapon can't be used
    if (A.kind === 'pc' && !extra.free && t.ammo && !ammo(A, t, true)) return;
    if (!extra.free) spend(A, t, tab, extra.slot);
    if (t.onUse && !extra.free) t.onUse(); // a thrown flask is gone now, not when it was picked
    // a rider armed before the roll (+ to hit), a toggle picked while aiming (versatile, −5 / +10…)
    const tog = (pick && pick.tog) || null;
    const bonus = [{ v: atkV, k: t.spellAtk ? 'Spell attack' : 'to hit' }, ...(B.smite && B.smite.hit && smiteFor(asThrown(t, pick.ft ?? 5, tog)) ? [{ v: B.smite.hit, k: String(B.smite.n).slice(0, 30) }] : []), ...(tog && tog.hit ? [{ v: tog.hit, k: tog.label || 'Choice' }] : [])];
    const label = (extra.label || `${t.n} ${t.spellAtk ? 'spell attack' : 'attack'} vs ${nm(tgt)}`).slice(0, 80);
    t = asThrown(t, pick.ft ?? 5, tog);
    const fx = (tog && tog.thrown) || (t.lng && /thrown|melee or ranged/i.test((t.m || '') + ' ' + (t.props || '')) && pick && pick.ft > 5) ? 't' : fxOf(t);
    if (t.ammo && A.kind === 'pc' && !extra.free) ammo(A, t); // an arrow, a bolt… (Ammo depletion)
    if (away && thrown) threw(A, t);
    // the conditions as they are now: a second strike no longer has what the first used up. A reaction may not see its target.
    const feet = pick.ft ?? (Number.isFinite(tgt.x) ? feetBetween(A.t, tgt, CELL, board.V.diag === 'alt') : 5);
    let req = { dice: [20], bonus, ...(pick.forced ? { adv: pick.adv } : { edge: attackEdge(A, tgt, t, feet) }), label: /attack|riposte|sentinel/i.test(label) ? label : label + ' (attack)', ...to, pend: 1, fx, ...srcOf(A, t), ...(critOn(A, t) < 20 ? { cr: critOn(A, t) } : {}) };
    req = withMods(A, { ...req, about: aboutFoe(tgt) }, 'atk', '', tgt, t);
    if (!t.ranged && !t.spellAtk && slipsFromStruck(A.t)) strike(A.t.id, tgt.id);
    for (const c of ['helped', 'hidden', ...(isFoe(A)(tgt) ? ['sanct'] : [])]) if ((A.t.cond || []).includes(c)) cond(A, A.t, c, 0); // Help is used up; attacking reveals you, and ends your own Sanctuary
    // Feinting Attack: advantage on this attack, and its die goes on the damage
    if ((A.t.cond || []).includes('feinting')) {
      cond(A, A.t, 'feinting', 0);
      extra = { ...extra, die: (extra.die || 0) || supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8 };
    }
    if (tgt && (tgt.cond || []).includes('distracted')) cond(A, tgt, 'distracted', 0); // Distracting Strike's advantage is used up
    for (const c of fxSpent(tgt, t)) cond(A, tgt, c, 0); // Guiding Bolt's too
    const r = await roll(A, req);
    if (t.spw) cast(A, t.spw, tgt); // the spell this weapon attack is part of
    if (t.casts) selfEffects(A, t, tgt);
    if ((t.k === 'spell' && !t.noCast) || t.casts) cast(A, t, tgt, { slot: extra.slot || (t.again ? t.lv : 0) }); // a Spiritual Weapon's later attacks cast nothing
    if (r) waitVerdict(A, t, tgt, r, { ...(t.k === 'spell' ? { first: !extra.free } : {}), ...extra, ...(tog ? { tog: { ...tog, dice: tog.dice ? parseDamage(tog.dice).dice : null } } : {}) });
    // Flurry of Blows: the second unarmed strike follows once this one is settled
    if (t.flurry === 2 && !extra.second) B.queue.unshift(() => act(A, { ...t, flurry: 1 }, tab, pick, { ...extra, free: 1, second: 1, label: `${t.n} (2nd strike) vs ${nm(tgt)}` }));
    return;
  }
  if (t.flurry && !tgt) return log(A, t, null, true);
  if (t.k === 'spell' || (t.info && t.info.feat && (tgt || t.item || Number.isFinite(extra.x)))) return spell(A, t, tab, tgt, extra.slot || 0, Number.isFinite(extra.x) ? { x: extra.x, y: extra.y } : {});
  // class abilities, maneuvers, features from the sheet and the rest
  if (t.loh || t.preserve) return more((m) => m.layOnHands(A, t, tab, tgt));
  if (t.potion && !t.pick) return more((m) => m.potion(A, t, tab));
  spend(A, t, tab);
  if (t.party) return more((m) => m.party(A, t));
  if (t.upTo) { // back up from 0 (Relentless Endurance)
    if ((A.t.hp || 0) < t.upTo) heal(A, A.t, t.upTo - (A.t.hp || 0), { spell: t.n });
    return log(A, t, null, true);
  }
  if (t.heal || t.temp) {
    // a flat amount (Wholeness of Body) or temporary HP (Dark One's Blessing) rolls nothing
    const [sides, bonus, count] = t.heal || [0, t.temp];
    const r = sides ? await roll(A, { dice: Array(count || 1).fill(sides), bonus: bonus ? [{ v: bonus, k: t.healBy || 'Level' }] : [], label: `${t.n}: healing` }) : null;
    if (r || !sides) heal(A, tgt || A.t, r ? r.total : bonus, { rid: r && r.id, temp: !!t.temp, spell: sides ? '' : t.n });
    if (t.ends && DM.endOn) DM.endOn([tgt || A.t], { what: t.ends }, { me: A.t, sp: t.n }); // a unicorn's touch also cures
    log(A, t, tgt, true);
    return;
  }
  // an ally attacks with their reaction (Commander's Strike: the DM table relays it)
  if (t.allyAtk && tgt) {
    if (B.role === 'player') B.toDm({ t: 'act', k: 'cmd', to: tgt.id, txt: t.n });
    else if (DM.commander) DM.commander(A.t, tgt);
    return;
  }
  // a superiority die (spent just now) for temporary HP (Rally), on its own (Ambush…), or a reduction (Parry,
  // Deflect Missiles pressed on the bar: the damage just taken comes back off)
  if (t.supTemp !== undefined || t.reduce || t.supRoll) {
    const d = t.reduce && !t.reduce.sup ? t.reduce.dice : [spentSup(A)];
    const m = t.supTemp !== undefined ? t.supTemp : t.reduce ? t.reduce.bonus : 0;
    const r = await roll(A, { dice: d, bonus: m ? [{ v: m, k: 'Modifier' }] : [], label: `${t.n}${tgt ? ' for ' + nm(tgt) : ''}` });
    if (r && t.reduce) heal(A, tgt || A.t, Math.min(extra.most || r.total, r.total), { rid: r.id, spell: t.n }); // the damage just taken comes back off
    if (r && t.supTemp !== undefined) heal(A, tgt || A.t, r.total, { temp: 1, rid: r.id });
    log(A, t, tgt);
    return;
  }
  if (t.hit === undefined || t.hit === null) {
    if (t.dash) patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
    if (t.dash) cond(A, A.t, 'dashing', 1); // the trail on every move this turn (apps/table/tokens/death.js moveSeen)
    if (t.dis || t.id === 'disengage') cond(A, A.t, 'disengaged', 1); // no opportunity attacks this turn (items 4, 21)
    selfEffects(A, t, tgt);
    // Divine Intervention…; Cutting Words' die comes off the roll it answers
    const rolled = t.rolls && roll(A, { dice: t.rolls, bonus: [], label: t.n, ...(t.trig === 'attacked' ? { neg: t.rolls.map((_, i) => i), ...(extra.of ? { of: extra.of } : {}) } : {}) });
    if (t.wait) rolled.then((r) => r && answered(A, t, r.total));
    if (t.vanish && DM.vanish) DM.vanish(A.t, t.n, t.vanish === 'stays');
    if (t.give === 'helped' && tgt && isFoe(A)(tgt)) cond(A, tgt, 'distracted', 1, { dur: 6 }); // Help against an enemy: the next attack on it has advantage
    else if (t.give && tgt) give(A, tgt, t);
    if (t.mark && tgt) cond(A, tgt, t.mark, 1);
    if (t.turn) turnUndead(A, t);
    // a class slot's save (Intimidating Presence): its DC from its ability, hidden from players
    else if (t.save && tgt && B.role === 'dm' && t.dcAb && A.c) saveFrom(A, t.n, tgt, t.save, 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab[t.dcAb]) || 10) / 2) - 5, t.cond || '');
    else if (t.save && tgt && B.role === 'dm') startSaveFor(A, t, tgt, t.save, null);
    // a monster action whose save or damage needs no roll to hit (Enslave, the Charms, Psychic Drain)
    else if (t.rider && tgt && B.role === 'dm' && !(t.parts && t.parts.length)) startSaveFor(A, t, tgt, t.rider.a, t.rider);
    // its damage rolls straight away (the DM's verdict as usual); its rider's save comes with the damage
    if (t.parts && t.parts.length && tgt && B.role === 'dm' && !t.save) damage(A, t, tgt, { dice: t.parts.flatMap((p) => p.dice), bonus: t.parts.reduce((s, p) => s + p.bonus, 0), type: t.parts[0].type, parts: t.parts }, false);
    else if (t.on && (tgt || !t.aim) && A.kind === 'mon') hitEffects(A, t, tgt || A.t); // nothing to roll: engulfed, flung, reeled in
    // a save from a feature (Stunning Strike, Telekinetic): the sheet's DC (or 8 + proficiency + Wisdom for ki) goes
    // to the DM table, hidden from players
    if (t.save && tgt && B.role === 'player' && A.c && !t.turn) B.toDm({ t: 'act', k: 'cast', sp: t.n, to: tgt.id, a: t.save, dc: t.dc || 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab[t.dcAb || 'wis']) || 10) / 2) - 5, c: t.cond || '' }); // dcAb
    // a die the feature rolls on its own (Deflect Missiles' 1d10…)
    if (!t.save && t.fromSheet && t.dice === undefined && /\b\d*d(4|6|8|10|12)\b/i.test(t.pdf || '') && !t.supDie && /reduce|regain|roll|add/i.test(t.pdf || '')) {
      const m = /\b(\d*)d(4|6|8|10|12)\s*(?:\+\s*(\d+))?/i.exec(t.pdf);
      roll(A, { dice: Array(+(m[1] || 1)).fill(+m[2]), bonus: m[3] ? [{ v: +m[3], k: t.n.slice(0, 20) }] : [], label: t.n });
    }
    // a monster's area or save action without a target picked (a legendary Wing Attack: everyone around it)
    log(A, t, tgt, true);
    if (A.kind === 'mon' && B.queue.length && !(t.parts && t.parts.length)) nextQueued(); // the next part of a Multiattack, the next ray
  }
}

/** What using it does to whoever uses it: its marker (Patient Defense's Dodge), conditions put on or ended (Empty Body, Stillness of Mind). */
/** `tgt`: whom it was used on, for an effect that only counts against them (Vow of Enmity). */
export function selfEffects(A, t, tgt = null) {
  if (t.self) cond(A, A.t, t.self, 1, tgt && tgt.id !== A.t.id ? { at: tgt.id } : null);
  for (const x of t.selfs || []) cond(A, A.t, x, 1);
  for (const x of t.cure || []) cond(A, A.t, x, 0);
  if (t.info && t.info.feat && t.temp) heal(A, A.t, t.temp, { temp: 1, spell: t.n });
}
/** A spell's or feature's damage roll for its save round: what the caster adds to it, and Empowered Spell's rerolls after. */
export async function saveDamage(A, t, d, sid, dice = d.dice) {
  const r = await roll(A, { dice, bonus: [...(d.bonus ? [{ v: d.bonus, k: d.type || 'damage' }] : []), ...affinity(A, t, d.type)], label: `${t.n}: damage`, sid, how: 's', ...spellDie(A, t) });
  if (r && t.meta === 'empowered') empowered(A, t, r);
}
const empowered = (A, t, r) => more((m) => m.empower(A, t, r)); // its prompt (bar-more.js)
const rollAgain = (...x) => more((m) => m.damageAgain(...x)); // Savage Attacker's (bar-feats.js)
/** How a spell's damage dice are rolled: at the most (Overchannel), or a 1 counted as a 2 for a type the caster is adept in. */
export function spellDie(A, t) {
  if (t.k !== 'spell' || !t.info || !t.info.dmg) return {};
  const types = [t.info.dmg, ...(t.info.dmg.more || [])].map((p) => p.type);
  const min = A.kind === 'pc' && A.c && CLS.read && CLS.read.pierces ? CLS.read.pierces(A.c).filter((x) => x.min && types.includes(x.type))[0] : null;
  return { ...(min ? { md: min.min } : {}), ...(t.mx ? { mx: 1 } : {}) };
}
// Elemental Affinity: Charisma on one damage roll of a spell of the dragon ancestor's type; Empowered Evocation: Intelligence on one of its school
const affinity = (A, t, type) => (t.k === 'spell' && A.kind === 'pc' && A.c && CLS.read && CLS.read.spellPlus ? CLS.read.spellPlus(A.c, type, t.school).map((x) => ({ v: x.v, k: x.n.slice(0, 30) })) : []);

/** The level its cantrips go by: a character's, or a monster's spellcaster level. */
export const casterLevel = (A, t) => (A.c ? A.c.lvl || 1 : t.clvl || 1);
// ---- spells without an attack roll (item 19 steps 2, 3, 5, 6; item 22)
async function spell(A, t, tab, tgt, slot, spot = {}) {
  const I = t.info || {};
  const lvl = casterLevel(A, t);
  spend(A, t, tab, slot);
  if (t.onUse) t.onUse(); // an item: one fewer, or a charge, now that it is really used
  const sid = 'c' + Math.random().toString(36).slice(2, 9);
  const at = slot || t.lv || 0;
  if (I.feat) selfEffects(A, t, tgt);
  if (I.again && I.again.dash) dash(A);
  if (only(t)) return cast(A, t, null, { slot: at, ...spot });
  if (I.smite) {
    // a smite: armed now, its dice (upcast) go on the next weapon hit; so does its save, on the creature struck
    B.smite = { ...scaledSmite(I, at), n: t.n, t, at, asks: !!(I.save || I.sub || (I.land && I.land.hit)), burst: !!(I.save && I.half) };
    cast(A, t, null, { slot: at });
    ui.toast(`${t.n} is ready: it goes on your next ${B.smite.what || 'weapon'} hit.`, true);
    return;
  }
  // Hex, Hunter's Mark: on the target now (Divine Favor and the rest: the DM's table puts them on with the cast)
  if (I.onHit && tgt && (t.mark || I.buff === 'marked' || I.buff === 'hexed')) cond(A, tgt, t.mark || I.buff, 1);
  aid(A, t, [tgt || A.t], at);
  if (I.heal && (tgt || t.aim === '')) {
    const h = scaledHeal(I, at, A.c);
    const r = h.dice.length ? await healRoll(A, tgt || A.t, { dice: h.dice, bonus: h.bonus ? [{ v: h.bonus, k: 'Spell mod' }] : [], label: `${t.n} on ${nm(tgt || A.t)}: healing` }) : null;
    heal(A, tgt || A.t, r ? r.total : h.bonus, { rid: r && r.id, spell: t.n, slot: at });
  }
  if (I.temp && !I.temp.turns) { // (Heroism's come at the start of each turn)
    const m = I.temp.mod && A.c && A.c.sc && A.c.ab ? mod(A.c.ab[(A.c.sc.ab || 'wis').toLowerCase()] || 10) : 0;
    // read from the spell's "At Higher Levels" (False Life: +5 per slot level); Armor of Agathys by name
    const up = I.up && I.up.per === 'temp' ? Math.max(0, at - (I.up.from || t.lv || 1)) * I.up.add : /armor of agathys/i.test(t.n) ? Math.max(0, at - (t.lv || 1)) * 5 : 0;
    const r = I.temp.dice.length ? await roll(A, { dice: I.temp.dice, bonus: [{ v: I.temp.bonus + up, k: 'Temp HP' }], label: `${t.n}: temporary HP` }) : null;
    heal(A, tgt || A.t, r ? r.total : I.temp.bonus + m + up, { temp: 1, rid: r && r.id });
  }
  // the caster takes it and the target heals from it (Life Transference)
  if (I.dmg && I.dmg.self && tgt) {
    const d = scaledDamage(I, at, lvl);
    const r = await roll(A, { dice: d.dice, bonus: [], label: `${t.n}: ${d.type || ''} damage to ${nm(A.t)}`, to: A.t.id, pend: 1, how: 's', ...(d.type ? { types: [d.type] } : {}), ...srcOf(A, t) });
    if (r) {
      if (B.role === 'player') B.pend.set(r.id, { A, t, tgt: A.t, r, kind: 'dmg' });
      heal(A, tgt, r.total * (I.dmg.give || 1), { rid: r.id, spell: t.n });
    }
    cast(A, t, tgt, { slot: at, sid });
    return;
  }
  // Magic Missile's darts (auto-hit): rolled now, sent to the DM to apply
  if (I.dmg && !I.atk && !I.save && tgt) {
    const d = scaledDamage(I, at, lvl);
    darts(A, t, [{ t: tgt, n: d.darts }], d);
    cast(A, t, tgt, { slot: at, sid });
    return;
  }
  cast(A, t, tgt, { slot: at, sid, ...spot });
  // a one-target save spell with damage: Roll damage, tied to the save (half on a success where the spell says so)
  if (I.save && I.dmg && tgt) {
    const d = scaledDamage(I, at, lvl);
    // Toll the Dead rolls d12s against a creature missing any HP (the DM table says which)
    const toll = () => (/^toll the dead$/i.test(t.n) ? (B.role === 'dm' ? (tgt.hpMax > 0 && tgt.hp < tgt.hpMax ? 12 : 8) : B.toll && B.toll.sid === sid ? B.toll.d : 8) : 0);
    saveNext(A, t, d, sid, `${esc(t.n)}: ${I.save.toUpperCase()} save called`, () => (toll() ? d.dice.map(() => toll()) : d.dice));
  }
  if (!I.heal && !I.temp && !I.dmg && !I.cond && !I.buff && !I.save && !tgt && !t.item) log(A, t, null, true);
}
/** A save has been called: its damage is still to roll (kept through a refresh, bar-kept.js). `dice`: the ones it comes to when it is rolled. */
export function saveNext(A, t, d, sid, head, dice = () => d.dice) {
  showNext(A, head, [['Roll damage', true, () => saveDamage(A, t, d, sid, dice())], ['Done', false, () => noDamage(A, sid)]]).dataset.due = sid;
  B.due = { id: sid, kind: 'save', A, t, d, head, dice };
}
/** Done, with no damage rolled: the DM's card for these saves stops waiting for it. */
export const noDamage = (A, sid) => (B.role === 'player' ? B.toDm({ t: 'act', k: 'react', c: 'nodmg', sid }) : DM.noDamage && DM.noDamage(A.t, sid));
/** A Dash as part of something else (Expeditious Retreat). */
function dash(A) {
  patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
  cond(A, A.t, 'dashing', 1);
}
/** Healing dice for a creature: the most they can give while it has Beacon of Hope, with nothing to roll. */
export async function healRoll(A, who, req) {
  if (!who || !fxFullHeal(who)) return roll(A, req);
  return { id: '', total: req.dice.reduce((n, d) => n + d, 0) + req.bonus.reduce((n, b) => n + b.v, 0) };
}
/** Aid: +5 current and maximum HP for each (+5 more for each slot level above 2nd). */
export function aid(A, t, tgts, slot) {
  if (/^aid$/i.test(t.n)) for (const x of tgts) heal(A, x, 5 + 5 * Math.max(0, (slot || 2) - 2), { max: 1 });
}
/** Several darts at one or more creatures: one damage roll per creature (each dart 1d4 + 1), waiting for the DM to apply. */
export async function darts(A, t, groups, d) {
  for (const g of groups) {
    const dice = Array(g.n).fill(0).flatMap(() => d.dice);
    const r = await roll(A, { dice: dice.slice(0, 40), bonus: [...(d.bonus ? [{ v: d.bonus * g.n, k: `${d.type || 'force'} (${g.n} dart${g.n > 1 ? 's' : ''})` }] : []), ...(g === groups[0] ? affinity(A, t, d.type) : [])], label: `${t.n} → ${nm(g.t)}: damage`, to: g.t.id, pend: 1, fx: fxOf(t), how: 's', ...(d.type ? { types: [d.type] } : {}), ...srcOf(A, t), ...spellDie(A, t) });
    if (r && B.role === 'player') B.pend.set(r.id, { A, t, tgt: g.t, r, kind: 'dmg' });
    if (r && t.meta === 'empowered' && g === groups[0]) more((m) => m.empower(A, t, r));
  }
}

// ---- A1: after an attack the DM decides; the result stays up until he does
export function waitVerdict(A, t, tgt, r, extra) {
  B.pend.set(r.id, { A, t, tgt, r, extra, kind: 'atk' });
  const btns = [];
  // Precision Attack: add the superiority die to the roll while the DM decides
  // a rider added to the roll itself (its slot's `before the roll` rider)
  if (A.kind === 'pc') for (const y of A.aslots.a.filter((x) => x.ride && x.ride.some((R) => R.pre))) {
    if (canPay(y, BAR.payInfo(A)).ok && y.ride.some((R) => R.pre && rideFits(R, t))) btns.push([`${y.n} (+d${supDie(A.c, A.st.sh.rs.sup || 0) || 8})`, false, () => addDie(A, y, r)]);
  }
  // Lucky: another d20, the better one counts (from the feature's reroll block and its pool)
  const luck = A.kind === 'pc' && A.c && CLS.read && CLS.read.luck(A.c)[0];
  const pool = luck && resourcesOf(A.c).find((x) => x.id === luck.res);
  if (pool && (A.st.sh.rs[luck.res] || 0) < pool.max) btns.push([`Use ${pool.n.replace(/s$/, '')}`.slice(0, 30), false, () => lucky(A, t, r, luck.res)]);
  // Bardic Inspiration on this character: add the die (item 13)
  if ((A.t.cond || []).includes('inspired')) btns.push([`Add inspiration (d${A.t.bi || 6})`, false, () => inspire(A, r)]);
  // the roll stage no longer shows its own "waiting on the DM" line for this roll, so this chip is the only one
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${r.total}</b> to hit — waiting on the DM`, btns, 'wait');
}
async function addDie(A, prec, r) {
  spend(A, { ...prec, free: 1 }, 'a');
  await roll(A, { dice: [spentSup(A)], bonus: [], label: prec.n, of: r.id });
}
async function lucky(A, t, r, res = 'luck') {
  patch(A, (sh) => { sh.rs[res] = (sh.rs[res] || 0) + 1; });
  await roll(A, { dice: [20], bonus: r.bonus, label: `${t.n}: luck point`, of: r.id });
}
async function inspire(A, r) {
  cond(A, A.t, 'inspired', 0);
  await roll(A, { dice: [A.t.bi || 6], bonus: [], label: 'Bardic Inspiration', of: r.id });
}
/** Bardic Inspiration on a check just rolled: the new total, once the player has seen the d20. */
export function inspireCheck(A, r, what) {
  if (!r || r.mask || !(A.t.cond || []).includes('inspired')) return;
  showNext(A, `${esc(what)}: <b>${r.total}</b>`, [[`Add inspiration (d${A.t.bi || 6})`, false, () => {
    cond(A, A.t, 'inspired', 0);
    roll(A, { dice: [A.t.bi || 6], bonus: [{ v: r.total, k: 'the check' }], label: `${what} + Bardic Inspiration`.slice(0, 80) });
  }], ['Keep it', false, () => {}]], 'wait');
}
/** The DM's verdict arrived (a DOWN message on a player's page; dm-verdict.js on the DM table). */
export function onVerdict(m) {
  const P = B.pend.get(m.rid);
  if (!P) return;
  B.pend.delete(m.rid);
  const { A, t, tgt, extra } = P;
  if (P.kind === 'dmg') {
    hideNext();
    nextQueued();
    return;
  }
  if (m.v === 'miss') {
    showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>Missed</b>`, [], 'wait');
    setTimeout(() => B.next && /Missed/.test(B.next.textContent) && hideNext(), 2600);
    nextQueued();
    return;
  }
  const crit = m.v === 'crit';
  /** @type {any} */
  const d = t.parts && t.parts.length ? { dice: t.parts.flatMap((p) => p.dice), bonus: t.parts.reduce((s, p) => s + p.bonus, 0), type: t.parts[0].type, parts: t.parts } : spellDice(A, t, extra && extra.slot);
  if (extra && extra.first) d.plus = affinity(A, t, d.type); // on the first damage roll only
  if (!d.dice.length && !d.bonus && !t.rider) {
    hitEffects(A, t, tgt); // a web: restrained, nothing to roll
    hideNext();
    nextQueued();
    return;
  }
  const btns = [[crit ? 'Roll critical damage' : 'Roll damage', true, () => damage(A, t, tgt, d, crit, { ...extra, ...riders(t) })]];
  // a monster's other damage, a choice (bar-mon.js, DM table only)
  if (A.kind === 'mon' && DM.altButtons) DM.altButtons(A, t, btns, crit, (t2, d2) => damage(A, t2, tgt, d2, crit, { ...extra, ...riders(t2) }), tgt, sneakWhy(A, tgt, P.r));
  // riders offered on a hit: Sneak Attack, Divine Smite (item 13); maneuvers (a superiority die each)
  const ons = [];
  if (A.kind === 'pc') {
    // the class slots' riders (Sneak Attack, Divine Smite, Stunning Strike, Divine Strike…), each where it fits
    for (const y of A.aslots.a.filter((x) => x.ride && x.when === 'hit')) for (const R of y.ride) {
      if (R.pre || (R.need === 'hurt' && m.full) || !rideFits(R, t) || (R.once && (B.once || {})[y.id] === B.turnKey) || !canPay(y, BAR.payInfo(A)).ok) continue;
      const go = (more) => () => damage(A, t, tgt, d, crit, { ...extra, ...riders(t), ride: { ...R, id: y.id, cost: y.cost, ...more } });
      // Sneak Attack says whether it applies; (N13) a smite at every slot level left
      if (R.perSlot) for (const L of [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.used < s.n).map((s) => s.lvl))].sort((a, b) => a - b)) ons.push([`Smite (${ORD[L]})`, go({ slot: L }), y]);
      else ons.push([R.need === 'advantage or ally' ? `Sneak Attack +${R.dice.length}d6${sneakWhy(A, tgt, P.r)}` : `${y.n}${R.label ? ': ' + R.label : R.sup ? ` +d${supDie(A.c, A.st.sh.rs.sup || 0) || 8}` : R.dice.length ? ` +${R.dice.length}d${R.dice[0]}` : ''}`, go(), y]);
    }
  }
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${crit ? 'Critical hit!' : 'Hit!'}</b>${smiteFor(t) ? ` <i>+ ${esc(B.smite.n)}</i>` : ''}`, btns, '', ons.length ? ons : null, B.queued && ons.some((o) => o[2] === B.queued) ? ons.find((o) => o[2] === B.queued)[0] : null);
  B.queued = null;
  B.next.dataset.due = m.rid;
  B.due = { id: m.rid, kind: 'hit', P, m };
}
// whether a rider fits this attack ('weapon', 'melee weapon', 'finesse,ranged', 'flurry', 'eldritch blast'…)
function rideFits(R, t) {
  const w = String(R.what || '');
  const weapon = t.k === 'atk';
  if (w === 'flurry') return !!t.flurry;
  if (w === 'unarmed') return !!(t.unarmed || t.unarmedStrike);
  if (w === 'eldritch blast') return /^eldritch blast$/i.test(t.n);
  if (w === 'attack') return true;
  if (w === 'melee') return !t.ranged && (weapon || !!t.unarmed);
  if (w === 'melee weapon') return weapon && !t.ranged;
  if (w === 'ranged' || w === 'ranged weapon') return weapon && !!t.ranged;
  if (w === 'finesse,ranged') return weapon && (!!t.ranged || /finesse/.test(t.props || '') || /finesse|dagger|rapier|shortsword|short sword|scimitar|whip/i.test(t.n + ' ' + (t.m || '')));
  return weapon;
}
function sneakWhy(A, tgt, r) {
  if (r && r.adv === -1) return ' (disadvantage: it doesn’t apply)';
  if (r && r.adv === 1) return ' (applies: advantage)';
  const duel = tgt && A.c && CLS.read && CLS.read.sneaksAlone ? CLS.read.sneaksAlone(A.c) : '';
  // by id: a token that moved since the attack is a new object
  const near = (o) => o.id !== A.t.id && o.lv === A.t.lv && !(o.cond || []).includes('dead') && gapFt(o, A.t, CELL) <= 5;
  if (duel && near(tgt) && !creatures().some((o) => o.id !== tgt.id && near(o))) return ` (applies: ${duel})`;
  const ally = tgt && creatures().find((o) => o.id !== A.t.id && o.id !== tgt.id && o.lv === tgt.lv && (o.k === 'p') === (A.t.k === 'p') && !outOfIt(o) && gapFt(o, tgt, CELL) <= 5);
  return ally ? ` (applies: ${ally.nm || 'an ally'} is next to it)` : ' (no advantage or ally next to it: DM’s call)';
}
const weaponHit = (t) => t.k === 'atk' && !t.spellAtk;
/** The armed smite spell, when this is the kind of weapon hit it goes on (a melee one, a ranged one, any). */
const smiteFor = (t) => (B.smite && weaponHit(t) && rideFits({ what: B.smite.what || 'weapon' }, t) ? B.smite : null);
// it goes on this hit (once)
function riders(t) {
  const s = smiteFor(t);
  if (!s) return {};
  B.smite = null;
  return { smiteSpell: s };
}
// a spell whose damage adds the spellcasting modifier (Spiritual Weapon, Magic Stone); Agonizing Blast adds Charisma to each Eldritch
// Blast beam (when the sheet has the invocation)
export function spellRider(A, t) {
  const c = A && A.c;
  if (!c || !c.ab) return 0;
  const m = (k) => mod(c.ab[k] || 10);
  if (t.info && t.info.dmg && t.info.dmg.mod && c.sc) return m(String(c.sc.ab || 'wis').toLowerCase());
  if (/^eldritch blast$/i.test(t.n) && characterHas(c, 'agonizing-blast')) return m('cha');
  return 0;
}
// a spell attack's damage at this character's level (cantrips) or the slot it was cast with
function spellDice(A, t, slot = 0) {
  if (t.info && t.info.dmg) {
    const d = scaledDamage(t.info, slot || t.lv, casterLevel(A, t));
    const plus = spellRider(A, t);
    return { dice: d.dice, bonus: d.bonus + plus, type: d.type, ...(d.parts ? { parts: d.parts.map((p, i) => (i ? p : { ...p, bonus: p.bonus + plus })) } : {}) };
  }
  const d = parseDamage(t.dmg || t.dmgText || '');
  if (t.k === 'spell' && !t.lv && d.dice.length && /increases|cantrip/i.test(t.f || '')) d.dice = Array(cantripTier(casterLevel(A, t))).fill(0).flatMap(() => d.dice);
  return d;
}
// one more of the weapon's dice for each step of Brutal Critical, on a melee weapon's critical hit
const brutal = (A, t, dice) => (weaponHit(t) && !t.ranged && dice.length && A.kind === 'pc' && A.c && CLS.read ? Array(CLS.read.critDice(A.c)).fill(dice[0]) : []);
/** Damage of one type, rolled apart from the attack's: a smite spell's, a weapon's own extra. Waits for the DM like it. */
const apart = (A, t, tgt, { dice, bonus = [], label, type, src = srcOf(A, t).src }) =>
  roll(A, { dice, bonus, label: label.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1, how: howOf(t), ...(type ? { types: [type] } : {}), ...(src ? { src } : {}) });
export async function damage(A, t, tgt, d, crit, extra = {}) {
  // each die with its type, when that isn't the attack's own
  const typed = (list, ty = '') => list.map((n) => ({ n, ...(ty ? { ty } : {}) }));
  const base = d.parts && d.parts.length > 1 ? d.parts.flatMap((p) => typed(p.dice, p.type)) : typed(d.dice);
  let dice = base.slice();
  const more = [];
  const less = []; // dice taken off the damage (Reduced: −1d4)
  if (extra.die) more.push({ n: extra.die }); // Commander's Strike, a reaction attack's own rider: the superiority die on a hit
  // a class rider picked on this hit: its dice (a smite's by the slot spent), its cost, once a turn
  const R = extra.ride || null;
  if (R) {
    if (R.once) B.once = { ...(B.once || {}), [R.id]: B.turnKey };
    if (R.slot) {
      const undead = tgt && new RegExp(String(R.vs || 'undead').replace(/,/g, '|'), 'i').test(((tgt.mon && library.srd && library.srd.m[tgt.mon]) || {}).t || '');
      for (let i = 0; i < smiteDice(R.slot, undead); i++) more.push({ n: 8, ty: R.type || 'radiant' });
      spend(A, { cost: { slot: R.slot }, free: 1 }, 'a', R.slot);
    } else {
      if (!R.own) more.push(...typed(R.dice, R.type));
      if (R.cost) spend(A, { cost: R.cost, free: 1 }, 'a');
      // a superiority die (spent just now): on this hit, or on a second creature next to it (Sweeping Attack)
      if (R.sup && R.sweep && tgt) sweep(A, t, tgt, spentSup(A));
      else if (R.sup) more.push({ n: spentSup(A) });
    }
  }
  // Improved Divine Smite — every melee weapon hit deals an extra 1d8 radiant (its class slot)
  if (A.kind === 'pc' && A.c && CLS.read) for (const x of CLS.read.autoRides(A.c)) if (rideFits(x, t)) more.push(...typed(x.dice, x.type));
  // Hunter's Mark, Hex (on the target, from this attacker) and riders while they last (Spirit Shroud, Divine Favor…)
  more.push(...markDice(A.t, tgt, t));
  // (dice with a type of their own are their own roll, below)
  const ew = (A.t.cond || []).includes('empowered') && A.t.ew && A.t.ew.dice && fits(A.t.ew.what, { aslot: t, kind: 'attack' }) ? A.t.ew : null;
  if (ew && !ew.type) more.push(...typed(ew.dice));
  if (ew && ew.once) cond(A, A.t, 'empowered', 0); // the next hit only: used up
  const fd = fxDamage(A.t, t, A.kind === 'pc' ? A.c : null); // lasting effects' damage bonuses and rerolls (blocks/fx.js)
  for (const x of fd.dice) (x.sign < 0 ? less : more).push({ n: x.n });
  if (extra.tog && extra.tog.dice) dice = typed(extra.tog.dice); // a toggle's damage dice (versatile, two hands)
  const own = dice.length; // the weapon's
  const extraDice = more.length;
  const first = dice;
  dice = dice.concat(more);
  if (crit) dice = dice.concat(first, more, ...Array(t.critX || (t.info && t.info.critX) || 0).fill(base), brutal(A, t, dice)); // the balor's three times; Brutal Critical
  dice = dice.slice(0, 38 - less.length);
  const neg = less.map((_, i) => dice.length + i);
  if (dice.length) dice = dice.concat(less);
  const bonus = t.offhand ? (t.offAb === undefined ? Math.min(0, d.bonus) : d.bonus - t.offAb) : d.bonus;
  // rage's bonus comes from its lasting effect (fd.bonus); a rider's own (Foe Slayer: Wisdom)
  const flat = d.parts && d.parts.length > 1 ? d.parts.map((p) => ({ v: p.bonus, ty: p.type })) : [{ v: bonus, ty: d.type }];
  const parts = [...flat.filter((p) => p.v).map((p) => ({ v: p.v, k: p.ty ? cap(p.ty) : 'damage', ty: p.ty })), ...(R && R.bonus ? [{ v: R.bonus, k: R.n.slice(0, 20), ty: R.type }] : []), ...(d.plus || []), ...fd.bonus, ...(extra.tog && extra.tog.bonus ? [{ v: extra.tog.bonus, k: extra.tog.label || 'Choice' }] : [])].slice(0, 6);
  if (dice.length || parts.reduce((s, b) => s + b.v, 0) > 0) { // ("1 piercing damage" has nothing to roll, and still lands)
    const types = d.parts && d.parts.length > 1 ? ' (' + d.parts.map((p) => p.type).join(' + ') + ')' : d.type && !bonus ? ` (${d.type})` : ''; // (a bonus says the type)
    const r = await roll(A, { ...typedRoll(d.type || '', dice.slice(0, 40), parts), how: howOf(t), label: `${t.n}${extra.tog && extra.tog.label ? ` (${extra.tog.label})` : ''}: ${crit ? 'critical ' : ''}damage${R && R.sup ? ' + ' + R.n : ''}${types}`.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1, ...srcOf(A, t), ...(fd.rd ? { rd: fd.rd } : {}), ...(neg.length ? { neg } : {}), ...spellDie(A, t) });
    if (r) {
      B.pend.set(r.id, { A, t, tgt, r, kind: 'dmg' });
      if (A.kind === 'mon' && DM.drains) DM.drains(r, A.t, t, crit ? d.dice.length + more.length : 0, tgt);
      if (A.kind === 'pc') showNext(A, `${esc(t.n)} damage: <b>${r.total}</b> — waiting on the DM`, [], 'wait');
      if (t.meta === 'empowered') empowered(A, t, r);
      // the weapon's own dice again for the better total, once a turn (its dice come first, and again after the rest on a critical hit)
      const again = weaponHit(t) && !t.ranged && A.kind === 'pc' && A.c && CLS.read && CLS.read.damageAgain ? CLS.read.damageAgain(A.c) : null;
      if (again && (B.once || {})[again.id] !== B.turnKey) rollAgain(A, t, r, own, crit ? own + extraDice : -1, again);
    }
  } else nextQueued();
  // a maneuver's save (Trip: Strength or prone), against the maneuver DC, which stays hidden from players
  // a smite spell's dice are their own roll, so the DM judges their type apart from the weapon's
  // a rider that is damage of its own, not the attack's: a critical hit doesn't double it (Hurl Through Hell)
  if (R && R.own && R.dice.length && tgt) await apart(A, t, tgt, { dice: R.dice, label: `${R.n}: damage (${R.type || 'extra'})`, type: R.type, src: 'm' });
  const sm = extra.smiteSpell;
  // its save goes to the DM first: a burst's dice (Hail of Thorns) are that save's damage
  const smSid = sm && sm.asks && tgt ? smiteHit(A, sm, tgt) : '';
  if (ew && ew.type && ew.dice.length) await apart(A, t, tgt, { dice: crit ? ew.dice.concat(ew.dice) : ew.dice, bonus: ew.hit ? [{ v: ew.hit, k: String(ew.n).slice(0, 30) }] : [], label: `${ew.n}: ${crit ? 'critical ' : ''}damage (${ew.type})`, type: ew.type, src: 's' });
  if (sm && sm.burst && smSid) await roll(A, { dice: sm.dice, bonus: [], label: `${sm.n}: damage`, sid: smSid, how: 's' });
  else if (sm && sm.dice.length) await apart(A, t, tgt, { dice: crit ? sm.dice.concat(sm.dice) : sm.dice, label: `${sm.n}: ${crit ? 'critical ' : ''}damage (${sm.type || 'extra'})`, type: sm.type, src: 's' });
  if (sm && sm.push && tgt) push(A, tgt, Math.max(1, Math.round(sm.push / 5))); // a rider's push
  const wr = t.hitx; // the attack's own rider block (t.rider is a monster's save rider)
  if (wr && wr.dice.length) await apart(A, t, tgt, { dice: crit ? wr.dice.concat(wr.dice) : wr.dice, label: `${t.n}: ${crit ? 'critical ' : ''}extra damage (${wr.type || 'extra'})`, type: wr.type });
  if (wr && wr.push && tgt) push(A, tgt, Math.max(1, Math.round(wr.push / 5)));
  if (wr && wr.save && tgt) saveFrom(A, t.n, tgt, wr.save, wr.dc || 0, wr.cond || ''); // Dagger of Venom: or poisoned
  // a monster's attack with a save in it (the wolf's bite: Strength save or prone)
  if (t.rider && B.role === 'dm') startSaveFor(A, t, tgt, t.rider.a, t.rider);
  // a class rider's save (Stunning Strike, Open Hand Technique), push or note
  if (R && tgt && R.save) saveFrom(A, `${R.n}${R.label ? ' (' + R.label + ')' : ''}`, tgt, R.save, R.dc || 0, R.cond || '');
  else if (R && tgt && R.push) push(A, tgt, Math.max(1, Math.round(R.push / 5)));
  // a marker the rider leaves on the target (Goading Attack, Distracting Strike)
  if (R && tgt && R.mark) cond(A, tgt, R.mark, 1, R.mark === 'goaded' ? { gd: A.t.id } : null);
  if (R && R.note) logUse(A, `${R.n}: ${R.note}`.slice(0, 80));
  hitEffects(A, t, tgt); // grappled, restrained, damage each turn…
  if (t.spw && tgt) await withSpell(A, t, tgt, crit);
}
/** A weapon attack made with a cantrip hit: the cantrip's own damage, and what goes on to a creature next to it (Green-Flame Blade). */
async function withSpell(A, t, tgt, crit) {
  const I = t.spw.info;
  const lvl = casterLevel(A, t.spw);
  if (I.dmg) {
    const d = scaledDamage(I, 0, lvl);
    if (d.dice.length) await apart(A, t, tgt, { dice: crit ? d.dice.concat(d.dice) : d.dice, label: `${t.spw.n}: ${crit ? 'critical ' : ''}damage (${d.type})`, type: d.type, src: 's' });
  }
  const L = I.leap;
  if (!L) return;
  const m = L.mod && A.c && A.c.sc && A.c.ab ? mod(A.c.ab[String(A.c.sc.ab || 'wis').toLowerCase()] || 10) : 0;
  const dice = L.by ? Array(stepAt(L.by, lvl)).fill(L.dice).flat() : L.dice;
  more((x) => x.leap(A, t.spw, tgt, { dice, bonus: L.bonus + m, type: L.type, ft: L.ft }));
}
// what a hit does besides its damage, once the DM has called it: his table does it (a player's page names the slot)
function hitEffects(A, t, tgt) {
  if (!t.on || !tgt) return;
  if (B.role === 'player') {
    if (t.wid) B.toDm({ t: 'act', k: 'onhit', to: tgt.id, sp: t.n.slice(0, 80), txt: t.wid });
  } else if (DM.onHit) DM.onHit(A, t, tgt);
}
// Sweeping Attack: a second creature within 5 ft of the first takes the die (if the attack would hit it: the DM decides)
function sweep(A, t, first, die) {
  startAim({ from: first, aslot: { n: 'Sweeping Attack: a second creature', aim: 'foe', rng: 5, k: 'atk' }, colour: KINDS.atk.c, title: '', isFoe: isFoe(A),
    pick: async (p) => {
      const r = await apart(A, t, p.t, { dice: [die], label: `Sweeping Attack → ${nm(p.t)}: damage`, type: parseDamage(t.dmg || '').type });
      if (r) B.pend.set(r.id, { A, t, tgt: p.t, r, kind: 'dmg' });
    }, cancel: () => {} });
}
function saveFrom(A, sp, tgt, a, dc, c, man = '') {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cast', sp, to: tgt.id, a, dc, c, ...(man ? { man } : {}) });
  else if (DM.startSave) DM.startSave({ targets: [tgt.id], a, dc, why: `${A.t.nm || 'Someone'}: ${sp}`, cond: c, dur: c === 'prone' ? 0 : 6, from: A.t.id });
}

/** An armed smite struck: the DM's table asks for its save. Returns the id its damage is rolled with. */
function smiteHit(A, sm, tgt) {
  const sid = 'c' + Math.random().toString(36).slice(2, 9);
  const d = { sp: sm.n, to: tgt.id, slot: sm.at || 0, sid };
  if (B.role === 'player') B.toDm({ t: 'act', k: 'smite', ...d });
  else if (DM.smite) DM.smite(A.t, { ...d, aslot: sm.t });
  return sid;
}

// ---- things the DM table carries out
export function cast(A, t, tgt, o = {}) {
  const pk = t.info && t.info.pk;
  const tg = { ...(o.tgts ? { tgts: o.tgts.map((x) => x.id) } : tgt ? { to: tgt.id } : {}), ...(pk >= 0 ? { n: pk + 1 } : t.info && t.info.upOn !== undefined ? { n: t.info.upOn + 1 } : {}), ...(t.again ? { on: 1 } : {}), ...(o.tpls && o.tpls.length ? { tpls: o.tpls } : {}), ...(Number.isFinite(o.x) ? { x: o.x, y: o.y } : {}) };
  if (t.mx && B.over === A.t.id) more((m) => m.overPaid(A, t, o.slot || t.lv || 1)); // Overchannel is used by this cast
  const how = /^(careful|heightened|extended)$/.test(t.meta || '') ? { man: t.meta } : {}; // Metamagic the DM's table carries out
  if (B.role === 'player') {
    B.toDm({ t: 'act', k: 'cast', sp: t.n, ...tg, ...(o.slot ? { slot: o.slot } : {}), ...(o.sid ? { sid: o.sid } : {}), ...(o.tpl ? { tpl: o.tpl } : {}), ...how });
    return;
  }
  if (DM.castFor) DM.castFor(A.t, { sp: t.n, ...tg, slot: o.slot || 0, sid: o.sid || '', tpl: o.tpl || '', aslot: t, byDm: 1, ...how }); // the DM's own bar
  else if (t.conc) cond(A, A.t, 'concentrating', 1);
}
/** `more`: { dur, gd: who goaded it, at: whom alone it counts against, brk: it ends when the creature attacks or casts (an invisibility potion) }. */
export function cond(A, tok, c, on, more = null) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cond', id: tok.id, c, on: on ? 1 : 0, ...(more && (more.gd || more.at) ? { to: more.gd || more.at } : {}), ...(more && more.dur ? { du: more.dur } : {}), ...(more && more.brk ? { n: 1 } : {}) });
  else if (DM.setCond) {
    if (more && more.gd) tok.gd = more.gd;
    if (more && more.at) tok.mkBy = { ...(tok.mkBy || {}), [c]: more.at };
    DM.setCond(tok, c, on, A.t, (more && more.dur) || 0); // a lasting effect's own duration
    if (more && more.brk) tok.ivb = 1;
  }
}
/** Healing, temporary HP or Aid's extra max HP for a creature: { temp, max, rid (the roll it waits for: item 16), spell }. */
export function heal(A, tok, n, o = {}) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'heal', id: tok.id, n, ...(o.temp ? { c: 'temp' } : o.max ? { c: 'max' } : o.half ? { c: 'half' } : {}), ...(o.slot ? { slot: o.slot } : {}), ...(o.rid ? { sid: o.rid } : {}), ...(o.spell ? { sp: o.spell } : {}) });
  else if (DM.healTok) DM.healTok(tok, n, A.t, { kind: o.temp ? 'temp' : o.max ? 'max' : 'heal', half: !!o.half, slot: o.slot || 0, rid: o.rid || '', spell: o.spell || '' });
}
function give(A, tgt, t) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cond', id: tgt.id, c: t.give, on: 1, ...(t.die ? { n: t.die } : {}) });
  else if (DM.setCond) {
    if (t.die) tgt.bi = t.die;
    DM.setCond(tgt, t.give, 1, A.t, t.give === 'inspired' ? 600 : t.give === 'helped' ? 6 : 0); // anything else: its own time (its lasting effect)
  }
}
function push(A, tgt, squares) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'push', to: tgt.id, n: squares });
  else if (DM.push) DM.push(A.t, tgt, squares);
}
function turnUndead(A, t) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'turn', sp: t.n, dc: A.c && A.c.sc ? A.c.sc.dc : 0 });
  else if (DM.turnUndead) DM.turnUndead(A.t, A.c && A.c.sc ? A.c.sc.dc : 0, t.n); // Turn the Unholy turns fiends too
}
export const logUse = (A, what) => (B.role === 'player' ? B.toDm({ t: 'act', k: 'use', txt: what.slice(0, 80), tab: 'a' }) : DM.logUse && DM.logUse(A.t, what, null, ''));
// the log, and (A6) an announcement on every screen for actions without a roll: "Riza — Dash"; item 14: Ready says to
// tell the DM the trigger
export function log(A, t, tgt, noRoll = false) {
  const ann = noRoll || (!t.chk && (t.hit === undefined || t.hit === null) && !t.heal);
  const txt = String(t.ann && typeof t.ann === 'string' ? t.ann : t.n).slice(0, 80);
  // a slot with its own animation plays it ('@recipe'); spells, saves and healing play theirs elsewhere
  const ic = String((t.anim && t.anim.use && !t.heal && !t.save && !t.rider && t.k !== 'spell' ? '@' + t.anim.use : ann && t.i) || '').slice(0, 16);
  if (B.role === 'player') B.toDm({ t: 'act', k: 'use', txt, tab: B.tab, ...(tgt ? { to: tgt.id } : {}), ...(ic ? { c: ic } : {}) });
  else if (DM.logUse) DM.logUse(A.t, txt, tgt, ic);
}
// a monster's save (bar-mon.js startSaveFor, the DM table only)
export const startSaveFor = (...x) => DM.saveFor && DM.saveFor(...x);
export function spend(A, t, tab, slot) {
  if ((t.notes || t.says) && DM.noteUse) DM.noteUse(A, t); // what its slot tells the DM
  if (t.metaSay) log(A, { ...t, n: t.metaSay, ann: t.metaSay }, null, true); // Metamagic: its points go with the spell's own cost
  return BAR.spend(A, t, tab, slot);
}
export const patch = (A, fn) => BAR.patch(A, fn);

// ---- the follow-up chip above the bar: "waiting on the DM", then Roll damage (and maneuvers) after his verdict
export function showNext(A, html, buttons, cls = '', mans = null, pre = null) {
  hideNext();
  const el = document.createElement('div');
  el.id = 'dnNext';
  if (cls) el.className = cls;
  el.innerHTML = `<span>${html}</span>` + buttons.map(([n, main], i) => `<button type="button" data-i="${i}" class="${main ? 'primary' : ''}">${n}</button>`).join('') +
    (mans ? `<span class="man">${mans.every((m) => m[2] && m[2].ride && m[2].ride.some((x) => x.sup)) ? 'Add a maneuver?' : 'Add?'} ${mans.map(([n], i) => `<button type="button" data-m="${i}" class="${pre && pre.startsWith(n.split(' ')[0]) ? 'primary' : ''}">${esc(n)}</button>`).join('')}</span>` : '');
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i], [data-m]');
    if (!b) return;
    if (b.closest('.keep')) return;
    hideNext();
    if (b.dataset.m !== undefined) mans[+b.dataset.m][1]();
    else buttons[+b.dataset.i][2](el);
  });
  document.body.append(el);
  B.next = el;
  nudges(); // it pulses every 5 s while it waits
  // the Lab's table rolls the damage or healing by itself (with the maneuver picked beforehand, if any)
  const i = PL.lab ? buttons.findIndex(([n, main]) => main && /^Roll (critical )?(damage|healing)/.test(n)) : -1;
  if (i >= 0) setTimeout(() => B.next === el && (el.querySelector('[data-m].primary') || el.querySelector(`[data-i="${i}"]`)).click(), 400);
  return el;
}
export function hideNext() {
  if (B.next) B.next.remove();
  B.next = null;
}
export { cancelAim, aiming };
