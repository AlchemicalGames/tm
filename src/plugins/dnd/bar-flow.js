// TM1.0.2: what a click on an Action bar slot does (moved out of action-bar.js, TM1.0.1's flow kept): an attack waits for
// the DM's verdict, then Roll damage (with maneuvers, Sneak Attack, Divine Smite or an armed smite spell on a hit); a
// spell places its area (players with the remote spell tool, the DM with his own — item 19 step 4), picks one or several
// targets (item 19 step 3), asks which slot when more than one level is free (step 6), rolls its darts or its damage
// for a save (step 2), heals, gives temporary HP, puts its marker on (Bless, Shield of Faith, Haste…: item 13) or a
// condition that needs no save (Invisibility, Sleep…); anything the game has no mechanic for still spends what it costs
// and is announced and logged (item 14). The same flow runs for a player, for the DM acting as anyone (item 17) and for
// a monster on its turn, so they can't drift.
import { TABLE } from '../table-api.js';
import { loadLive } from '../play/index.js';
import { resourcesOf, canPay, attackMods, supDie, maneuverDC, KINDS } from '../../rules/actions.js';
import { parseDamage, slotsLeft, classLevel, SKILLS } from '../../rules/character.js';
import { scaledDamage, scaledHeal, targetsAt, cantripTier, scaledSmite } from '../../rules/targeting.js';
import { rollMods, markDice, smiteDice, gapFt } from '../../rules/effects.js';
import { CLS } from '../../rules/blocks/cls.js';
import { fxDamage } from '../../rules/blocks/fx.js';
import { CELL } from '../../stamps/art/index.js';
import { startAim, cancelAim, aiming } from './aim.js';
import { B, DM, BAR, esc, nm, fxOf, typeOf, ORD } from './bar-state.js';
import { contest, layOnHands, potion, chooseSlot, placeArea, castMany, metamagic, recover, flexible } from './bar-more.js';
import { useObject, useItem, readyPick, ammo } from './bar-items.js';

// ---- rolling: a player's own roll, or the DM's (a monster's, or a character he acts for, shown as theirs)
export async function roll(A, req) {
  const live = await loadLive();
  if (B.role === 'dm') return live.dm.dmRoll({ ...req, who: A.t.id, label: A.kind === 'pc' ? `${req.label} (by DM)`.slice(0, 80) : req.label });
  return live.playerRoll(req);
}
/** Bless, Bane, Help, Faerie Fire, Rage on Strength, Dodge on Dexterity saves… on a d20 request (item 13). */
export function withMods(A, req, kind, ab = '', target = null, aslot = null) {
  const m = rollMods(A.t, kind, ab, target, aslot, A.c);
  const dice = req.dice.slice();
  const neg = [];
  for (const d of m.dice) {
    dice.push(d.n);
    if (d.sign < 0) neg.push(dice.length - 1);
  }
  const adv = req.adv === 1 || req.adv === -1 ? req.adv : m.adv.length && !m.dis.length ? 1 : m.dis.length && !m.adv.length ? -1 : 0;
  const tags = m.dice.map((d) => d.k).concat(m.adv.length ? [] : []);
  for (const d of m.dice) if (d.use) cond(A, A.t, d.use, 0); // TM1.0.5: Guidance / Resistance are used up by this roll
  for (const u of m.used || []) cond(A, A.t, u, 0); // TM1.12.0: a lasting effect that ends when used (Help)
  return { ...req, dice, ...(neg.length ? { neg } : {}), bonus: [...(req.bonus || []), ...m.bonus].slice(0, 6), adv, label: tags.length ? `${req.label} + ${tags.join(', ')}`.slice(0, 80) : req.label, ...(m.rr ? { rr: m.rr } : {}), ...(m.mn ? { mn: m.mn } : {}) };
}
export const isFoe = (A) => (t) => (A.kind === 'pc' ? t.k !== 'p' : t.k === 'p');
// a ranged attacker with an enemy next to it has disadvantage
export function withNear(t) {
  const near = TABLE.V.tokens.some((o) => o !== t && o.lv === t.lv && (o.k === 'p') !== (t.k === 'p') && !(o.cond || []).includes('dead') && Math.max(Math.abs(o.x - t.x), Math.abs(o.y - t.y)) <= CELL * 1.05 * ((o.sz || 1) + (t.sz || 1)) / 2 + 2 && (TABLE.tokPlayers ? TABLE.tokPlayers(o) || B.role === 'dm' : true));
  return { ...t, near };
}
// Great Weapon Master / Sharpshooter: −5 to hit, +10 damage (a switch on the target banner)
function powerFeat(A, t) {
  if (A.kind !== 'pc' || !A.c || !t.atk) return null;
  const feats = String(A.c.feats || '');
  if (!t.ranged && /great weapon master/i.test(feats) && /great|maul|glaive|halberd|pike|heavy|lance/i.test(t.n + ' ' + (t.m || ''))) return 'Great Weapon Master';
  if (t.ranged && /sharpshooter/i.test(feats)) return 'Sharpshooter';
  return null;
}
// a spell attack with a range is a ranged attack (an enemy next to you gives disadvantage); a touch is melee
const atkSlot = (t) => (t.spellAtk && t.ranged === undefined ? { ...t, ranged: (t.rng || 5) > 5 } : t);
// TM1.0.6: Pack Tactics — advantage when one of its allies (not incapacitated) is within 5 ft of the target
function packTactics(A, target) {
  const m = A.kind === 'mon' && A.t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[A.t.mon];
  if (!m || !target || !(m.tr || []).some(([n]) => /^pack tactics/i.test(n))) return false;
  const out = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
  return TABLE.V.tokens.some((o) => o !== A.t && o !== target && o.lv === target.lv && (o.k === 'p') === (A.t.k === 'p') && !(o.cond || []).some((c) => out.includes(c)) && gapFt(o, target, CELL) <= 5);
}
// TM1.0.6: Reliable Talent (rogue 11+) on a skill the character is proficient in
function reliable(A, k) {
  if (A.kind !== 'pc' || !A.c || classLevel(A.c, 'rogue') < 11) return false;
  const sk = SKILLS.find((x) => x[0] === k);
  const ab = sk && A.c.ab ? Math.floor(((A.c.ab[sk[2]] || 10) - 10) / 2) : 0;
  return !!sk && ((A.c.sk && A.c.sk[k]) || 0) - ab >= (A.c.prof || 2);
}
const ally = (A, t) => t && (A.kind === 'pc' ? t.k === 'p' : t.k !== 'p');

/** A slot was clicked. `tab` 'a' | 'b' | 'r' | 'l' (a monster's legendary action). */
export function use(A, t, tab, slot = 0) {
  hideNext();
  // a choice first: Step of the Wind (Dash or Disengage), Search (Perception or Investigation)
  // TM1.0.5 (item 17): Cunning Action — one slot, three choices
  // TM1.12.0: choose blocks — Ready (which action) and Use an object (which item); the readied action, on its trigger
  if (t.pick === 'action tab') return readyPick(A, t, tab);
  if (t.pick === 'items') return useObject(A, t, tab, potion);
  if (t.itemId) return useItem(A, t, tab);
  if (t.inv === 'readied' && B.readied && B.readied.who === A.t.id) {
    const x = B.readied.t;
    B.readied = null;
    return use(A, { ...x, readied: 1 }, 'r');
  }
  // TM1.13.0: a class slot's choices (Cunning Action, Step of the Wind, Fast Hands…): an action's rules, or a marker
  if (t.choose) return showNext(A, `${esc(t.n)}:`, t.choose.map(([n, o], i) => [n, i === 0, () => (o.pick ? use(A, { ...t, ...o, choose: null, cost: null }, tab) : act(A, { ...t, ...o, choose: null }, tab, null))]));
  // TM1.13.0: Metamagic first (a sorcerer with options and points left), then the spell as changed
  if (t.k === 'spell' && A.kind === 'pc' && !t.meta && CLS.read && CLS.read.metas(A.c).length && metamagic(A, t, tab, slot)) return;
  if (t.recover) return recover(A, t, tab);
  if (t.flex) return flexible(A, t, tab);
  if (t.chk2) return showNext(A, `${esc(t.n)}:`, [[cap(t.chk), true, () => act(A, { ...t, chk2: '' }, tab, null)], [cap(t.chk2), false, () => act(A, { ...t, chk: t.chk2, chk2: '' }, tab, null)]]);
  if (t.multi && t.id === 'multi' && t.chain && t.chain.length && DM.multiattack) return DM.multiattack(A, t); // TM1.0.6: bar-mon.js (DM table only)
  // item 19 step 6: more than one slot level free and the spell does more when cast higher → which slot?
  if (t.cost && t.cost.slot && t.info && t.info.up && !slot && A.kind === 'pc') {
    const levels = [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.lvl >= t.cost.slot && s.used < s.n).map((s) => s.lvl))];
    if (levels.length > 1) return chooseSlot(A, t, levels, (L) => use(A, t, tab, L));
  }
  if (A.kind === 'mon' && !slot && DM.msSlot && DM.msSlot(A, t, tab)) return; // TM1.10.1 (S19): which of its slots (bar-mon.js)
  const at = slot || (t.cost && t.cost.slot) || 0;
  if (t.aim === 'area') return placeArea(A, t, tab, at);
  // a maneuver that rides on a hit (Trip, Pushing…), Sneak Attack, Divine Smite: offered at their moment
  if (t.when === 'hit' || t.when === 'atk') {
    B.queued = t;
    TABLE.toast(`${t.n}: it’s offered ${t.when === 'hit' ? 'after the DM says Hit' : 'while the DM decides your attack'}.`, true);
    return;
  }
  if (t.aim) {
    B.armed = t;
    BAR.redraw();
    const pw = powerFeat(A, t);
    const count = t.flurry ? 1 : targetsAt(t.info || { multi: t.multi, lvl: t.lv }, at); // TM1.10.1 (S10): Cause Fear's extra creatures
    startAim({
      from: (t.swFrom && TABLE.tokById(t.swFrom)) || A.t, aslot: t, colour: KINDS[t.k].c, title: B.role === 'dm' ? A.t.nm : '', isFoe: isFoe(A), count, again: !!(t.multi && t.multi.again),
      // TM1.0.6 (N4, C5): spell attacks get the same advantage, disadvantage and automatic criticals as weapons
      mods: (t.hit !== undefined && t.hit !== null) || t.spellAtk ? (target, ft) => attackMods({ ...withNear(A.t), pack: packTactics(A, target) }, target, atkSlot(t), ft) : null,
      label: () => (t.hit !== undefined && t.hit !== null ? ` · ${t.hit >= 0 ? '+' : ''}${t.hit} to hit` : t.spellAtk && A.c && A.c.sc ? ` · +${A.c.sc.atk} to hit` : t.atkBonus ? ` · +${t.atkBonus} to hit` : ''),
      power: pw ? { label: '−5 / +10', title: `${pw}: −5 to hit, +10 damage`, on: B.power, set: (v) => (B.power = v) } : null,
      // TM1.12.0: the weapon's choices (two hands, throw), remembered per weapon
      toggles: t.tog && t.tog.length ? t.tog.map((g) => ({ ...g, on: !!(B.tog && B.tog[t.n + ':' + g.label]) })) : null,
      togSet: (L) => { B.tog = B.tog || {}; for (const g of L) B.tog[t.n + ':' + g.label] = !!g.on; },
      pick: (p, all) => {
        B.armed = null;
        if (all && all.length > 1) return castMany(A, t, tab, all, at);
        act(A, t, tab, p, { slot: at });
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
const cap = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());

/** Start what's next in the queue (the next attack of a Multiattack, the next ray), or nothing. */
export function nextQueued() {
  const f = B.queue.shift();
  if (f) setTimeout(f, 300);
}

export async function act(A, t, tab, pick, extraIn = {}) {
  let extra = extraIn;
  const tgt = pick && pick.t;
  const to = tgt ? { to: tgt.id } : {};
  const what = tgt ? `${t.n} vs ${nm(tgt)}` : t.n;
  if (t.contest) return contest(A, t, tab, tgt);
  // a check: Hide, Search
  if (t.chk) {
    const b = A.kind === 'pc' ? (A.c && A.c.sk ? A.c.sk[t.chk] || 0 : 0) : t.bon || 0;
    spend(A, t, tab);
    const req = withMods(A, { dice: [20], bonus: b ? [{ v: b, k: cap(t.chk) }] : [], label: what, ...to }, 'check', t.chk === 'athletics' ? 'str' : '');
    if (t.self === 'hidden') req.label = `${what}: Stealth (the DM decides)`; // TM1.10.1 (S20)
    if (reliable(A, t.chk)) req.label = `${req.label} (Reliable Talent: a d20 under 10 counts as 10)`.slice(0, 80); // TM1.0.6
    roll(A, req);
    if ((A.t.cond || []).includes('helped')) cond(A, A.t, 'helped', 0); // TM1.10.1 (S20): Help on a check is used up
    if (t.self) cond(A, A.t, t.self, 1);
    log(A, t, tgt);
    return;
  }
  // an attack: d20 + to hit, with advantage or disadvantage from the conditions and range; then the DM decides
  const atkV = t.spellAtk ? (A.c && A.c.sc && A.c.sc.atk) || t.atkBonus || 0 : t.hit;
  if (((t.hit !== undefined && t.hit !== null) || t.spellAtk) && tgt) {
    if (!extra.free) spend(A, t, tab, extra.slot);
    const power = !!(pick && pick.power && powerFeat(A, t));
    // TM1.12.0: a rider armed before the roll (+ to hit), a toggle picked while aiming (versatile, −5 / +10…)
    const tog = (pick && pick.tog) || null;
    const bonus = [{ v: atkV, k: t.spellAtk ? 'Spell attack' : 'to hit' }, ...(power ? [{ v: -5, k: powerFeat(A, t) }] : []), ...(B.smite && B.smite.hit && t.k === 'atk' ? [{ v: B.smite.hit, k: String(B.smite.n).slice(0, 30) }] : []), ...(tog && tog.hit ? [{ v: tog.hit, k: tog.label || 'Choice' }] : [])];
    const label = (extra.label || `${t.n} ${t.spellAtk ? 'spell attack' : 'attack'} vs ${nm(tgt)}`).slice(0, 80);
    const fx = (tog && tog.thrown) || (t.lng && /thrown|melee or ranged/i.test((t.m || '') + ' ' + (t.props || '')) && pick && pick.ft > 5) ? 't' : fxOf(t);
    if (t.ammo && A.kind === 'pc' && !extra.free) ammo(A, t); // TM1.12.0: an arrow, a bolt… counted, never blocking
    let req = { dice: [20], bonus, adv: (pick && pick.adv) || 0, label: /attack|riposte|sentinel/i.test(label) ? label : label + ' (attack)', ...to, pend: 1, fx };
    req = withMods(A, req, 'atk', '', tgt, t);
    for (const c of ['helped', 'hidden']) if ((A.t.cond || []).includes(c)) cond(A, A.t, c, 0); // Help is used up; TM1.10.1 (S20): attacking reveals you
    // Feinting Attack: advantage on this attack, and its die goes on the damage
    if ((A.t.cond || []).includes('feinting')) {
      cond(A, A.t, 'feinting', 0);
      extra = { ...extra, die: (extra.die || 0) || supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8 };
    }
    if (tgt && (tgt.cond || []).includes('distracted')) cond(A, tgt, 'distracted', 0); // Distracting Strike's advantage is used up
    const r = await roll(A, req);
    if (t.k === 'spell' && !t.noCast) cast(A, t, tgt, { slot: extra.slot }); // TM1.0.5: a Spiritual Weapon's later attacks cast nothing
    if (r) waitVerdict(A, t, tgt, r, { ...extra, power, ...(tog ? { tog: { ...tog, dice: tog.dice ? parseDamage(tog.dice).dice : null } } : {}) });
    // Flurry of Blows: the second unarmed strike follows once this one is settled
    if (t.flurry === 2 && !extra.second) B.queue.unshift(() => act(A, { ...t, flurry: 1 }, tab, pick, { ...extra, free: 1, second: 1, label: `${t.n} (2nd strike) vs ${nm(tgt)}` }));
    return;
  }
  if (t.flurry && !tgt) return log(A, t, null, true);
  if (t.k === 'spell') return spell(A, t, tab, tgt, extra.slot || 0);
  // class abilities, maneuvers, features from the sheet and the rest
  if (t.loh || t.preserve) return layOnHands(A, t, tab, tgt);
  if (t.potion && !t.pick) return potion(A, t, tab);
  spend(A, t, tab);
  if (t.heal || t.temp) {
    // TM1.13.0: a flat amount (Wholeness of Body) or temporary HP (Dark One's Blessing) rolls nothing
    const [sides, bonus, count] = t.heal || [0, t.temp];
    const r = sides ? await roll(A, { dice: Array(count || 1).fill(sides), bonus: bonus ? [{ v: bonus, k: 'Level' }] : [], label: `${t.n}: healing` }) : null;
    if (r || !sides) heal(A, tgt || A.t, r ? r.total : bonus, { rid: r && r.id, temp: !!t.temp, spell: sides ? '' : t.n });
    log(A, t, tgt, true);
    return;
  }
  if (t.man === 'commanders strike' && tgt) {
    // the ally gets "attack with your reaction (+dN damage)" (the DM table relays it)
    if (B.role === 'player') B.toDm({ t: 'act', k: 'cmd', to: tgt.id, txt: t.n });
    else if (DM.commander) DM.commander(A.t, tgt);
    return;
  }
  if (t.man === 'parry' || t.man === 'rally') {
    const d = supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8;
    const m = A.c ? Math.floor((((t.man === 'parry' ? A.c.ab.dex : A.c.ab.cha) || 10) - 10) / 2) : 0;
    const r = await roll(A, { dice: [d], bonus: m ? [{ v: m, k: t.man === 'parry' ? 'Dex' : 'Cha' }] : [], label: `${t.n}${tgt ? ' for ' + nm(tgt) : ''}` });
    if (r && t.man === 'parry') heal(A, A.t, r.total, { rid: r.id }); // the damage just taken comes back off
    if (r && t.man === 'rally') heal(A, tgt || A.t, r.total, { temp: 1, rid: r.id }); // TM1.0.2: Rally gives temporary HP
    log(A, t, tgt);
    return;
  }
  if (t.man === 'feinting attack') cond(A, A.t, 'feinting', 1); // TM1.0.2: advantage on your next attack; the die goes on its damage
  if (t.man === 'evasive footwork') TABLE.toast(`Evasive Footwork: +${supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8} AC while you move (tell the DM).`, true);
  if (t.hit === undefined || t.hit === null) {
    if (t.dash) patch(A, (sh) => { sh.dsh = Math.min(4, (sh.dsh || 0) + 1); });
    if (t.dis || t.id === 'disengage') cond(A, A.t, 'disengaged', 1); // TM1.0.2: no opportunity attacks this turn (items 4, 21)
    if (t.self) cond(A, A.t, t.self, 1); // TM1.13.0: Patient Defense puts Dodge's marker on from its slot
    for (const x of t.selfs || []) cond(A, A.t, x, 1); // Empty Body: invisible too
    for (const x of t.cure || []) cond(A, A.t, x, 0); // Stillness of Mind
    if (t.rolls) roll(A, { dice: t.rolls, bonus: [], label: t.n }); // Cutting Words, Divine Intervention…
    if (t.give && tgt) give(A, tgt, t);
    if (t.mark && tgt) cond(A, tgt, t.mark, 1);
    if (t.turn) turnUndead(A, t);
    // TM1.13.0: a class slot's save (Intimidating Presence): its DC from its ability, hidden from players
    else if (t.save && tgt && B.role === 'dm' && t.dcAb && A.c) saveFrom(A, t.n, tgt, t.save, 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab[t.dcAb]) || 10) / 2) - 5, t.cond || '');
    else if (t.save && tgt && B.role === 'dm') startSaveFor(A, t, tgt, t.save, null);
    // TM1.10.1 (S5): a monster action whose save or damage needs no roll to hit (Enslave, the Charms, Psychic Drain)
    else if (t.rider && tgt && B.role === 'dm' && !(t.parts && t.parts.length)) startSaveFor(A, t, tgt, t.rider.a, t.rider);
    // its damage rolls straight away (the DM's verdict as usual); its rider's save comes with the damage
    if (t.parts && t.parts.length && tgt && B.role === 'dm' && !t.save) damage(A, t, tgt, { dice: t.parts.flatMap((p) => p.dice), bonus: t.parts.reduce((s, p) => s + p.bonus, 0), type: t.parts[0].type, parts: t.parts }, false);
    // a save from a feature (Stunning Strike, Telekinetic): the sheet's DC (or 8 + proficiency + Wisdom for ki) goes
    // to the DM table, hidden from players
    if (t.save && tgt && B.role === 'player' && A.c && !t.turn) B.toDm({ t: 'act', k: 'cast', sp: t.n, to: tgt.id, a: t.save, dc: t.dc || 8 + (A.c.prof || 2) + Math.floor(((A.c.ab && A.c.ab[t.dcAb || 'wis']) || 10) / 2) - 5, c: t.cond || '' }); // TM1.10.1 (S16): dcAb
    // a die the feature rolls on its own (Deflect Missiles' 1d10…)
    if (!t.save && t.fromSheet && t.dice === undefined && /\b\d*d(4|6|8|10|12)\b/i.test(t.pdf || '') && !t.supDie && /reduce|regain|roll|add/i.test(t.pdf || '')) {
      const m = /\b(\d*)d(4|6|8|10|12)\s*(?:\+\s*(\d+))?/i.exec(t.pdf);
      roll(A, { dice: Array(+(m[1] || 1)).fill(+m[2]), bonus: m[3] ? [{ v: +m[3], k: t.n.slice(0, 20) }] : [], label: t.n });
    }
    // a monster's area or save action without a target picked (a legendary Wing Attack: everyone around it)
    log(A, t, tgt, true);
  }
}

// ---- spells without an attack roll (item 19 steps 2, 3, 5, 6; item 22)
async function spell(A, t, tab, tgt, slot) {
  const I = t.info || {};
  const lvl = A.c ? A.c.lvl || 1 : 1;
  spend(A, t, tab, slot);
  const sid = 'c' + Math.random().toString(36).slice(2, 9);
  const at = slot || t.lv || 0;
  if (I.smite) {
    // a smite: armed now, its dice (upcast, TM1.10.1) go on the next weapon hit
    B.smite = { ...scaledSmite(I, at), n: t.n, save: I.save };
    cast(A, t, null, { slot: at });
    TABLE.toast(`${t.n} is ready: it goes on your next weapon hit.`, true);
    return;
  }
  if (I.onHit) {
    // Hex, Hunter's Mark, Divine Favor, Spirit Shroud…: added to the caster's hits while it lasts
    if (tgt && (t.mark || I.buff === 'marked' || I.buff === 'hexed')) cond(A, tgt, t.mark || I.buff, 1);
    else cond(A, A.t, 'empowered', 1, { ew: { n: t.n, dice: I.onHit.dice, type: I.onHit.type } });
  }
  if (I.heal && (tgt || t.aim === '')) {
    const h = scaledHeal(I, at, A.c);
    const r = h.dice.length ? await roll(A, { dice: h.dice, bonus: h.bonus ? [{ v: h.bonus, k: 'Spell mod' }] : [], label: `${t.n} on ${nm(tgt || A.t)}: healing` }) : null;
    heal(A, tgt || A.t, r ? r.total : h.bonus, { rid: r && r.id, spell: t.n });
  }
  if (I.temp) {
    const m = I.temp.mod && A.c && A.c.sc && A.c.ab ? Math.floor(((A.c.ab[(A.c.sc.ab || 'wis').toLowerCase()] || 10) - 10) / 2) : 0;
    // TM1.0.6 (C11): read from the spell's "At Higher Levels" (False Life: +5 per slot level); Armor of Agathys by name
    const up = I.up && I.up.per === 'temp' ? Math.max(0, at - (I.up.from || t.lv || 1)) * I.up.add : /armor of agathys/i.test(t.n) ? Math.max(0, at - (t.lv || 1)) * 5 : 0;
    const r = I.temp.dice.length ? await roll(A, { dice: I.temp.dice, bonus: [{ v: I.temp.bonus + up, k: 'Temp HP' }], label: `${t.n}: temporary HP` }) : null;
    heal(A, tgt || A.t, r ? r.total : I.temp.bonus + m + up, { temp: 1, rid: r && r.id });
  }
  // Magic Missile's darts (auto-hit): rolled now, sent to the DM to apply
  if (I.dmg && !I.atk && !I.save && tgt) {
    const d = scaledDamage(I, at, lvl);
    darts(A, t, [{ t: tgt, n: d.darts }], d);
    cast(A, t, tgt, { slot: at, sid });
    return;
  }
  cast(A, t, tgt, { slot: at, sid });
  // a one-target save spell with damage: Roll damage, tied to the save (half on a success where the spell says so)
  if (I.save && I.dmg && tgt) {
    const d = scaledDamage(I, at, lvl);
    // TM1.0.5 (item 17): Toll the Dead rolls d12s against a creature missing any HP (the DM table says which)
    const toll = () => (/^toll the dead$/i.test(t.n) ? (B.role === 'dm' ? (tgt.hpMax > 0 && tgt.hp < tgt.hpMax ? 12 : 8) : B.toll && B.toll.sid === sid ? B.toll.d : 8) : 0);
    showNext(A, `${esc(t.n)}: ${I.save.toUpperCase()} save called`, [['Roll damage', true, () => roll(A, { dice: toll() ? d.dice.map(() => toll()) : d.dice, bonus: d.bonus ? [{ v: d.bonus, k: d.type || 'damage' }] : [], label: `${t.n}: damage`, sid })], ['Done', false, () => {}]]);
  }
  if (!I.heal && !I.temp && !I.dmg && !I.cond && !I.buff && !I.save && !tgt) log(A, t, null, true);
}
/** Several darts at one or more creatures: one damage roll per creature (each dart 1d4 + 1), waiting for the DM to apply. */
export async function darts(A, t, groups, d) {
  for (const g of groups) {
    const dice = Array(g.n).fill(0).flatMap(() => d.dice);
    const r = await roll(A, { dice: dice.slice(0, 40), bonus: d.bonus ? [{ v: d.bonus * g.n, k: `${d.type || 'force'} (${g.n} dart${g.n > 1 ? 's' : ''})` }] : [], label: `${t.n} → ${nm(g.t)}: damage`, to: g.t.id, pend: 1, fx: fxOf(t) });
    if (r && B.role === 'player') B.pend.set(r.id, { A, t, tgt: g.t, r, kind: 'dmg' });
  }
}

// ---- A1: after an attack the DM decides; the result stays up until he does
function waitVerdict(A, t, tgt, r, extra) {
  B.pend.set(r.id, { A, t, tgt, r, extra, kind: 'atk' });
  const btns = [];
  // Precision Attack: add the superiority die to the roll while the DM decides
  const prec = A.kind === 'pc' && A.aslots.a.find((x) => x.man === 'precision attack');
  if (prec && canPay(prec, BAR.payInfo(A)).ok) btns.push([`Precision (+d${supDie(A.c, A.st.sh.rs.sup || 0)})`, false, () => addDie(A, prec, r)]);
  // Lucky: another d20, the better one counts
  const luck = A.kind === 'pc' && A.c && resourcesOf(A.c).find((x) => x.id === 'luck');
  if (luck && (A.st.sh.rs.luck || 0) < luck.max) btns.push(['Use a luck point', false, () => lucky(A, t, r)]);
  // Bardic Inspiration on this character: add the die (item 13)
  if ((A.t.cond || []).includes('inspired')) btns.push([`Add inspiration (d${A.t.bi || 6})`, false, () => inspire(A, r)]);
  // TM1.0.2 (item 5): the roll stage no longer shows its own "waiting on the DM" line for this roll, so this chip is the only one
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${r.total}</b> to hit — waiting on the DM`, btns, 'wait');
}
async function addDie(A, prec, r) {
  spend(A, { ...prec, free: 1 }, 'a');
  const d = supDie(A.c, Math.max(0, (A.st.sh.rs.sup || 1) - 1)) || 8;
  await roll(A, { dice: [d], bonus: [], label: 'Precision Attack', of: r.id });
}
async function lucky(A, t, r) {
  patch(A, (sh) => { sh.rs.luck = (sh.rs.luck || 0) + 1; });
  await roll(A, { dice: [20], bonus: r.bonus, label: `${t.n}: luck point`, of: r.id });
}
async function inspire(A, r) {
  cond(A, A.t, 'inspired', 0);
  await roll(A, { dice: [A.t.bi || 6], bonus: [], label: 'Bardic Inspiration', of: r.id });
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
  const d = t.parts && t.parts.length ? { dice: t.parts.flatMap((p) => p.dice), bonus: t.parts.reduce((s, p) => s + p.bonus, 0), type: t.parts[0].type, parts: t.parts } : spellDice(A, t);
  if (!d.dice.length && !d.bonus && !t.rider) {
    if (t.on && B.role === 'dm' && DM.onHit) DM.onHit(A, t, tgt); // TM1.10.1 (S4): a web: restrained, nothing to roll
    hideNext();
    nextQueued();
    return;
  }
  const btns = [[crit ? 'Roll critical damage' : 'Roll damage', true, () => damage(A, t, tgt, d, crit, { ...extra, ...riders() })]];
  // TM1.0.6 (C8): a monster's other damage, a choice (bar-mon.js, DM table only)
  if (A.kind === 'mon' && t.alts && DM.altButtons) DM.altButtons(A, t, btns, crit, (t2, d2) => damage(A, t2, tgt, d2, crit, { ...extra, ...riders() }));
  // maneuvers that ride on a hit: each spends a superiority die and adds it to the damage; Sneak Attack and Divine
  // Smite (item 13) are offered the same way
  const ons = [];
  if (A.kind === 'pc') {
    for (const x of A.aslots.a.filter((y) => y.when === 'hit' && y.man && canPay(y, BAR.payInfo(A)).ok)) ons.push([x.n.replace(/ Attack$/, ''), () => damage(A, t, tgt, d, crit, { ...extra, ...riders(), man: x }), x]);
    // TM1.13.0: the class slots' riders (Sneak Attack, Divine Smite, Stunning Strike, Divine Strike…), each where it fits
    for (const y of A.aslots.a.filter((x) => x.ride && x.when === 'hit')) for (const R of y.ride) {
      if (!rideFits(R, t) || (R.once && (B.once || {})[y.id] === B.turnKey) || !canPay(y, BAR.payInfo(A)).ok) continue;
      const go = (more) => () => damage(A, t, tgt, d, crit, { ...extra, ...riders(), ride: { ...R, id: y.id, cost: y.cost, ...more } });
      // TM1.0.6 (C7): Sneak Attack says whether it applies; (N13) a smite at every slot level left
      if (R.perSlot) for (const L of [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.used < s.n && !s.pact).map((s) => s.lvl))].sort((a, b) => a - b)) ons.push([`Smite (${ORD[L]})`, go({ slot: L }), y]);
      else ons.push([R.need ? `Sneak Attack +${R.dice.length}d6${sneakWhy(A, tgt, P.r)}` : `${y.n}${R.label ? ': ' + R.label : R.dice.length ? ` +${R.dice.length}d${R.dice[0]}` : ''}`, go(), y]);
    }
  }
  showNext(A, `${esc(t.n)}${tgt ? ' vs ' + esc(nm(tgt)) : ''}: <b>${crit ? 'Critical hit!' : 'Hit!'}</b>${B.smite ? ` <i>+ ${esc(B.smite.n)}</i>` : ''}`, btns, '', ons.length ? ons : null, B.queued && ons.some((o) => o[2] === B.queued) ? ons.find((o) => o[2] === B.queued)[0] : null);
  B.queued = null;
}
// TM1.13.0: whether a rider fits this attack ('weapon', 'melee weapon', 'finesse,ranged', 'flurry', 'eldritch blast'…)
function rideFits(R, t) {
  const w = String(R.what || '');
  const weapon = t.k === 'atk';
  if (w === 'flurry') return !!t.flurry;
  if (w === 'unarmed') return !!(t.unarmed || t.unarmedStrike);
  if (w === 'eldritch blast') return /^eldritch blast$/i.test(t.n);
  if (w === 'attack') return true;
  if (w === 'melee') return !t.ranged && (weapon || !!t.unarmed);
  if (w === 'melee weapon') return weapon && !t.ranged;
  if (w === 'finesse,ranged') return weapon && (!!t.ranged || /finesse/.test(t.props || '') || /finesse|dagger|rapier|shortsword|short sword|scimitar|whip/i.test(t.n + ' ' + (t.m || '')));
  return weapon;
}
function sneakWhy(A, tgt, r) {
  const adv = r && r.drop >= 0 && r.res[r.keep] > r.res[r.drop];
  const dis = r && r.drop >= 0 && r.res[r.keep] < r.res[r.drop];
  if (dis) return ' (disadvantage: it doesn’t apply)';
  if (adv) return ' (applies: advantage)';
  const out = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified', 'dead'];
  const ally = tgt && TABLE.V.tokens.find((o) => o !== A.t && o !== tgt && o.lv === tgt.lv && (o.k === 'p') === (A.t.k === 'p') && !(o.cond || []).some((c) => out.includes(c)) && gapFt(o, tgt, CELL) <= 5);
  return ally ? ` (applies: ${ally.nm || 'an ally'} is next to it)` : ' (no advantage or ally next to it: DM’s call)';
}
// an armed smite spell goes on this hit (once)
function riders() {
  const s = B.smite;
  if (!s) return {};
  B.smite = null;
  return { smiteSpell: s };
}
// TM1.0.5 (item 17): Spiritual Weapon adds the spellcasting modifier; Agonizing Blast adds Charisma to each Eldritch
// Blast beam (when the sheet has the invocation)
export function spellRider(A, t) {
  const c = A && A.c;
  if (!c || !c.ab) return 0;
  const m = (k) => Math.floor(((c.ab[k] || 10) - 10) / 2);
  if (/^spiritual weapon/i.test(t.n) && c.sc) return m(String(c.sc.ab || 'wis').toLowerCase());
  if (/^eldritch blast$/i.test(t.n) && /agonizing blast/i.test(String(c.feats || '') + ' ' + String(c.notes || ''))) return m('cha');
  return 0;
}
// a spell attack's damage at this character's level (cantrips) or the slot it was cast with
function spellDice(A, t) {
  if (t.info && t.info.dmg) {
    const d = scaledDamage(t.info, t.castAt || t.lv, A.c ? A.c.lvl || 1 : t.clvl || 1); // TM1.10.1 (S19): a monster's spellcaster level
    return { dice: d.dice, bonus: d.bonus + spellRider(A, t), type: d.type };
  }
  const d = parseDamage(t.dmg || t.dmgText || '');
  if (t.k === 'spell' && !t.lv && d.dice.length && /increases|cantrip/i.test(t.f || '')) d.dice = Array(cantripTier(A.c ? A.c.lvl : t.clvl || 1)).fill(0).flatMap(() => d.dice);
  return d;
}
export async function damage(A, t, tgt, d, crit, extra = {}) {
  const man = extra.man || null;
  let dice = d.dice.slice();
  const more = [];
  if (man) {
    const md = supDie(A.c, A.st.sh.rs.sup || 0) || 8;
    spend(A, { ...man, free: 1 }, 'a');
    if (man.man === 'sweeping attack' && tgt) sweep(A, t, tgt, md); // its die hurts a second creature next to the first
    else more.push(md);
  }
  if (extra.die) more.push(extra.die); // Commander's Strike, Riposte: the superiority die on a hit
  // TM1.13.0: a class rider picked on this hit: its dice (a smite's by the slot spent), its cost, once a turn
  const R = extra.ride || null;
  if (R) {
    if (R.once) B.once = { ...(B.once || {}), [R.id]: B.turnKey };
    if (R.slot) {
      const undead = tgt && new RegExp(String(R.vs || 'undead').replace(/,/g, '|'), 'i').test(((tgt.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[tgt.mon]) || {}).t || '');
      for (let i = 0; i < smiteDice(R.slot, undead); i++) more.push(8);
      spend(A, { cost: { slot: R.slot }, free: 1 }, 'a', R.slot);
    } else {
      more.push(...R.dice);
      if (R.cost) spend(A, { cost: R.cost, free: 1 }, 'a');
    }
  }
  // TM1.0.6 (N13): Improved Divine Smite — every melee weapon hit deals an extra 1d8 radiant (TM1.13.0: its class slot)
  if (A.kind === 'pc' && A.c && CLS.read) for (const x of CLS.read.autoRides(A.c)) if (rideFits(x, t)) more.push(...x.dice);
  // Hunter's Mark, Hex (on the target, from this attacker) and riders while they last (Spirit Shroud, Divine Favor…)
  for (const m of markDice(A.t, tgt)) more.push(m.n);
  if ((A.t.cond || []).includes('empowered') && A.t.ew && A.t.ew.dice) more.push(...A.t.ew.dice);
  const fd = fxDamage(A.t, t, A.kind === 'pc' ? A.c : null); // TM1.12.0: lasting effects' damage bonuses and rerolls (blocks/fx.js)
  more.push(...fd.dice.map((x) => x.n));
  if (extra.tog && extra.tog.dice) dice = extra.tog.dice.slice(); // TM1.12.0: a toggle's damage dice (versatile, two hands)
  dice = dice.concat(more);
  if (crit) dice = dice.concat(extra.tog && extra.tog.dice ? extra.tog.dice : d.dice, more, ...Array(t.critX || 0).fill(d.dice)); // TM1.10.1: the balor's three times
  const bonus = t.offhand ? (t.offAb === undefined ? Math.min(0, d.bonus) : d.bonus - t.offAb) : d.bonus;
  // TM1.13.0: rage's bonus comes from its lasting effect (fd.bonus); a rider's own (Foe Slayer: Wisdom)
  const parts = [...(bonus ? [{ v: bonus, k: d.type ? cap(d.type) : 'damage' }] : []), ...(R && R.bonus ? [{ v: R.bonus, k: R.n.slice(0, 20) }] : []), ...(extra.power ? [{ v: 10, k: 'Power attack' }] : []), ...fd.bonus, ...(extra.tog && extra.tog.bonus ? [{ v: extra.tog.bonus, k: extra.tog.label || 'Choice' }] : [])].slice(0, 6);
  if (dice.length) {
    const types = d.parts && d.parts.length > 1 ? ' (' + d.parts.map((p) => p.type).join(' + ') + ')' : '';
    const r = await roll(A, { dice: dice.slice(0, 40), bonus: parts, label: `${t.n}${extra.tog && extra.tog.label ? ` (${extra.tog.label})` : ''}: ${crit ? 'critical ' : ''}damage${man ? ' + ' + man.n : ''}${types}`.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1, ...(fd.rd ? { rd: fd.rd } : {}) });
    if (r) {
      B.pend.set(r.id, { A, t, tgt, r, kind: 'dmg' });
      if (A.kind === 'pc') showNext(A, `${esc(t.n)} damage: <b>${r.total}</b> — waiting on the DM`, [], 'wait');
    }
  } else {
    if (d.bonus > 0 && tgt && DM.flatHit) DM.flatHit(A, t, tgt, d.bonus); // TM1.10.1 (S13): "1 piercing damage"
    nextQueued();
  }
  // a maneuver's save (Trip: Strength or prone), against the maneuver DC, which stays hidden from players
  if (man && man.save && tgt && A.kind === 'pc') saveFrom(A, man.n, tgt, man.save, maneuverDC(A.c), man.cond || '', man.man);
  if (man && tgt && ['goading attack', 'distracting strike'].includes(man.man)) cond(A, tgt, man.man === 'goading attack' ? 'goaded' : 'distracted', 1, man.man === 'goading attack' ? { gd: A.t.id } : null);
  if (man && man.man === 'pushing attack' && tgt) push(A, tgt, 3);
  // TM1.10.1 (S10): a smite spell's dice are their own roll, so the DM judges their type apart from the weapon's
  const sm = extra.smiteSpell;
  if (sm && sm.dice.length) await roll(A, { dice: crit ? sm.dice.concat(sm.dice) : sm.dice, bonus: [], label: `${sm.n}: ${crit ? 'critical ' : ''}damage (${sm.type || 'extra'})`.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1 });
  if (sm && sm.push && tgt) push(A, tgt, Math.max(1, Math.round(sm.push / 5))); // TM1.12.0: a rider's push
  const wr = t.hitx; // TM1.12.0: the attack's own rider block (t.rider is a monster's save rider)
  if (wr && wr.dice.length) await roll(A, { dice: crit ? wr.dice.concat(wr.dice) : wr.dice, bonus: [], label: `${t.n}: ${crit ? 'critical ' : ''}extra damage (${wr.type || 'extra'})`.slice(0, 80), ...(tgt ? { to: tgt.id } : {}), pend: 1 });
  if (wr && wr.push && tgt) push(A, tgt, Math.max(1, Math.round(wr.push / 5)));
  if (extra.smiteSpell && extra.smiteSpell.save && tgt) saveFrom(A, extra.smiteSpell.n, tgt, extra.smiteSpell.save, A.c && A.c.sc ? A.c.sc.dc : 0, extra.smiteSpell.cond || '');
  // a monster's attack with a save in it (the wolf's bite: Strength save or prone)
  if (t.rider && B.role === 'dm') startSaveFor(A, t, tgt, t.rider.a, t.rider);
  // TM1.13.0: a class rider's save (Stunning Strike, Open Hand Technique), push or note
  if (R && tgt && R.save) saveFrom(A, `${R.n}${R.label ? ' (' + R.label + ')' : ''}`, tgt, R.save, R.dc || 0, R.cond || '');
  else if (R && tgt && R.push) push(A, tgt, Math.max(1, Math.round(R.push / 5)));
  if (R && R.note) logUse(A, `${R.n}: ${R.note}`.slice(0, 80));
  if (t.on && B.role === 'dm' && DM.onHit) DM.onHit(A, t, tgt); // TM1.10.1 (S4): grappled, restrained, damage each turn…
}
// Sweeping Attack: a second creature within 5 ft of the first takes the die (if the attack would hit it: the DM decides)
function sweep(A, t, first, die) {
  startAim({ from: first, aslot: { n: 'Sweeping Attack: a second creature', aim: 'foe', rng: 5, k: 'atk' }, colour: KINDS.atk.c, title: '', isFoe: isFoe(A),
    pick: async (p) => {
      const r = await roll(A, { dice: [die], bonus: [], label: `Sweeping Attack → ${nm(p.t)}: damage`, to: p.t.id, pend: 1 });
      if (r) B.pend.set(r.id, { A, t, tgt: p.t, r, kind: 'dmg' });
    }, cancel: () => {} });
}
function saveFrom(A, sp, tgt, a, dc, c, man = '') {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cast', sp, to: tgt.id, a, dc, c, ...(man ? { man } : {}) });
  else if (DM.startSave) DM.startSave({ targets: [tgt.id], a, dc, why: `${A.t.nm || 'Someone'}: ${sp}`, cond: c, dur: 6, from: A.t.id });
}

// ---- things the DM table carries out
export function cast(A, t, tgt, o = {}) {
  const tg = o.tgts ? { tgts: o.tgts.map((x) => x.id) } : tgt ? { to: tgt.id } : {};
  if (B.role === 'player') {
    B.toDm({ t: 'act', k: 'cast', sp: t.n, ...tg, ...(o.slot ? { slot: o.slot } : {}), ...(o.sid ? { sid: o.sid } : {}), ...(o.tpl ? { tpl: o.tpl } : {}) });
    return;
  }
  if (DM.castFor) DM.castFor(A.t, { sp: t.n, ...tg, slot: o.slot || 0, sid: o.sid || '', tpl: o.tpl || '', aslot: t, byDm: 1 }); // TM1.0.5: the DM's own bar
  else if (t.conc) cond(A, A.t, 'concentrating', 1);
}
export function cond(A, tok, c, on, more = null) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cond', id: tok.id, c, on: on ? 1 : 0, ...(more && more.ew ? { txt: more.ew.n, n: more.ew.dice[0] || 6, dc: more.ew.dice.length } : {}), ...(more && more.gd ? { to: more.gd } : {}), ...(more && more.dur ? { du: more.dur } : {}) });
  else if (DM.setCond) {
    if (more && more.ew) tok.ew = more.ew;
    if (more && more.gd) tok.gd = more.gd;
    DM.setCond(tok, c, on, A.t, (more && more.dur) || 0); // TM1.12.0: a lasting effect's own duration
  }
}
/** Healing, temporary HP or Aid's extra max HP for a creature: { temp, max, rid (the roll it waits for: item 16), spell }. */
export function heal(A, tok, n, o = {}) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'heal', id: tok.id, n, ...(o.temp ? { c: 'temp' } : o.max ? { c: 'max' } : {}), ...(o.rid ? { sid: o.rid } : {}), ...(o.spell ? { sp: o.spell } : {}) });
  else if (DM.healTok) DM.healTok(tok, n, A.t, { kind: o.temp ? 'temp' : o.max ? 'max' : 'heal', rid: o.rid || '', spell: o.spell || '' });
}
function give(A, tgt, t) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'cond', id: tgt.id, c: t.give, on: 1, ...(t.die ? { n: t.die } : {}) });
  else if (DM.setCond) {
    if (t.die) tgt.bi = t.die;
    DM.setCond(tgt, t.give, 1, A.t, t.give === 'inspired' ? 600 : 6);
  }
}
function push(A, tgt, squares) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'push', to: tgt.id, n: squares });
  else if (DM.push) DM.push(A.t, tgt, squares);
}
function turnUndead(A, t) {
  if (B.role === 'player') B.toDm({ t: 'act', k: 'turn', sp: t.n, dc: A.c && A.c.sc ? A.c.sc.dc : 0 });
  else if (DM.turnUndead) DM.turnUndead(A.t, A.c && A.c.sc ? A.c.sc.dc : 0, t.n); // TM1.13.0: Turn the Unholy turns fiends too
}
export const logUse = (A, what) => (B.role === 'player' ? B.toDm({ t: 'act', k: 'use', txt: what.slice(0, 80), tab: 'a' }) : DM.logUse && DM.logUse(A.t, what, null, ''));
// the log, and (A6) an announcement on every screen for actions without a roll: "Riza — Dash"; item 14: Ready says to
// tell the DM the trigger
export function log(A, t, tgt, noRoll = false) {
  const ann = noRoll || (!t.chk && (t.hit === undefined || t.hit === null) && !t.heal);
  const txt = String(t.ann && typeof t.ann === 'string' ? t.ann : t.n).slice(0, 80);
  // TM1.10.1 (S6): a slot with its own animation plays it ('@recipe'); spells, saves and healing play theirs elsewhere
  const ic = String((t.anim && t.anim.use && !t.heal && !t.save && !t.rider && t.k !== 'spell' ? '@' + t.anim.use : ann && t.i) || '').slice(0, 16);
  if (B.role === 'player') B.toDm({ t: 'act', k: 'use', txt, tab: B.tab, ...(tgt ? { to: tgt.id } : {}), ...(ic ? { c: ic } : {}) });
  else if (DM.logUse) DM.logUse(A.t, txt, tgt, ic);
}
// TM1.10.1: a monster's save (bar-mon.js startSaveFor, the DM table only)
export const startSaveFor = (...x) => DM.saveFor && DM.saveFor(...x);
export const spend = (A, t, tab, slot) => BAR.spend(A, t, tab, slot);
export const patch = (A, fn) => BAR.patch(A, fn);

// ---- the follow-up chip above the bar: "waiting on the DM", then Roll damage (and maneuvers) after his verdict
export function showNext(A, html, buttons, cls = '', mans = null, pre = null) {
  hideNext();
  const el = document.createElement('div');
  el.id = 'dnNext';
  if (cls) el.className = cls;
  el.innerHTML = `<span>${html}</span>` + buttons.map(([n, main], i) => `<button type="button" data-i="${i}" class="${main ? 'primary' : ''}">${n}</button>`).join('') +
    (mans ? `<span class="man">${mans.every((m) => m[2] && m[2].man) ? 'Add a maneuver?' : 'Add?'} ${mans.map(([n], i) => `<button type="button" data-m="${i}" class="${pre && pre.startsWith(n.split(' ')[0]) ? 'primary' : ''}">${esc(n)}</button>`).join('')}</span>` : '');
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
  // TM1.11.0: the Lab's table rolls the damage or healing by itself (with the maneuver picked beforehand, if any)
  const i = TABLE.lab ? buttons.findIndex(([n, main]) => main && /^Roll (critical )?(damage|healing)/.test(n)) : -1;
  if (i >= 0) setTimeout(() => B.next === el && (el.querySelector('[data-m].primary') || el.querySelector(`[data-i="${i}"]`)).click(), 400);
  return el;
}
export function hideNext() {
  if (B.next) B.next.remove();
  B.next = null;
}
export { cancelAim, aiming };
