// From a slot's effect blocks to the rules the table works from. A slot says what it does as blocks (a hit
// list holding damage, a save holding a condition…); the bar, the aiming and the DM's rolls read the same rules
// they always have, made here from those blocks. The DM still decides every result. Pure functions.
import { diceList, diceText } from './dice.js';
import { actionRules } from './act-read.js';
import { choiceOf } from './choice.js';
import { buffsOf } from './fx.js';
import { endWords } from '../endable.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** Every block in a slot's result lists, in order: hit, fail, save, always. */
export const blocksOf = (s) => [...list(s.hit), ...list(s.fail), ...list(s.save), ...list(s.always)];
const first = (s, b) => blocksOf(s).find((x) => x && x.b === b) || null;
/** The other blocks of a kind in the same result list as the first (Ice Storm's cold, Flame Strike's radiant). */
function others(s, b, one) {
  const L = one ? [s.hit, s.fail, s.save, s.always].map(list).find((l) => l.includes(one)) : null;
  return L ? L.filter((x) => x && x.b === b && x !== one) : [];
}
const dice = (b) => diceList(b.dice) || [];
/** A save.repeat block as the table reads it: { when: 'end' | 'start' | 'dmg' | 'action', dmg: [parts] }; `n`: it takes that many
 *  successes to end it, and as many failures bring `then` (Flesh to Stone); `a`: its ability, when no save came first. */
const WHEN = { 'start of its turn': 'start', 'when damaged': 'dmg', 'as an action': 'action' };
export function repOf(L) {
  const b = list(L).find((x) => x && x.b === 'save.repeat');
  if (!b) return null;
  const d = list(b.fail).filter((x) => x.b === 'damage').map(part);
  return { when: WHEN[b.when] || 'end', ...(d.length ? { dmg: d } : {}), ...(b.n > 1 || b.then ? { n: b.n || 1, then: b.then || '', ...(b.lasts ? { tdur: b.lasts } : {}), ...(b.ok ? { only: 1 } : {}) } : {}), ...(b.a ? { a: b.a } : {}) };
}
const markOf = (b) => ({ c: b.b === 'noHeal' ? 'noheal' : b.look, ...(b.dur ? { dur: b.dur } : {}), ...(b.till ? { till: b.till } : {}), ...(b.self ? { self: 1 } : {}) });
/** The markers a result list leaves: its lasting effects, and "can't regain hit points". */
const marksIn = (s, k, L = list(s[k])) => [...buffsOf(s, k, L), ...L.filter((x) => x && x.b === 'noHeal')];
/** What a list of blocks does to a creature: { cond, cdur, ctill, marks, rep, dmg: [parts] } (only what it has). */
function bits(L, s, k) {
  const c = L.find((x) => x && x.b === 'condition');
  const marks = marksIn(s, k, L).map(markOf);
  const dmg = L.filter((x) => x && x.b === 'damage').map(part);
  const rep = repOf(L);
  return { ...(c ? { cond: c.cond } : {}), ...(c && c.dur ? { cdur: c.dur } : {}), ...(c && c.till ? { ctill: c.till } : {}), ...(marks.length ? { marks } : {}), ...(rep ? { rep } : {}), ...(dmg.length ? { dmg } : {}) };
}
/** The rules only some spells have: more lasting effects, a choice, a save after the hit, using it again. */
function moreRules(s, main) {
  const out = {};
  const marks = {};
  for (const k of ['hit', 'fail', 'always']) {
    const M = marksIn(s, k).filter((b) => b.b === 'noHeal' || b.look !== main).map(markOf);
    if (M.length) marks[k] = M;
    const pick = list(s[k]).find((x) => x && x.b === 'choose');
    const of = pick && choiceOf(pick);
    if (of) {
      const opts = of.map(({ n, block, ...o }) => ({ n, in: k, ...o, ...(!block ? {} : block.b === 'note' ? { twice: 1 } : block.b === 'save' ? { ...bits(list(block.fail), s, k), ...(block.half ? { half: 1 } : {}) } : bits([block], s, k)) }));
      out[pick.each ? 'rand' : 'pick'] = opts;
    }
    const sv = k !== 'fail' && list(s[k]).find((x) => x && x.b === 'save');
    if (sv) out.sub = { on: k, a: sv.a, ...(sv.half ? { half: 1 } : {}), ...(sv.others ? { others: 1 } : {}), ...bits(list(sv.fail), s, k) };
    const land = k === 'always' ? [] : list(s[k]).filter((x) => x && (x.b === 'ongoing' || x.b === 'forcedMove'));
    if (land.length) out.land = { ...out.land, [k]: land };
  }
  if (Object.keys(marks).length) out.marks = marks;
  Object.assign(out, beside(s));
  const again = list(s.always).find((x) => x && x.b === 'again');
  if (again) out.again = againRules(s, again);
  if (s.roll && s.roll.later) out.later = 1;
  if (s.roll && s.roll.willing) out.willing = 1;
  if (s.roll && s.roll.foes) out.foes = s.roll.foes; // every enemy within this many feet of the spot saves
  return out;
}
/** What isn't damage, a condition or a marker: moving at once, ending effects, bringing back, hit-point limits. */
function beside(s) {
  const out = {};
  for (const on of ['always', 'fail']) for (const b of list(s[on])) {
    if (!b) continue;
    if (b.b === 'teleport' && b.ft) out.tele = { ft: b.ft, who: b.who || 'self', on };
    else if (b.b === 'end' && endWords(b.what).length) out.ends = [...(out.ends || []), { what: endWords(b.what), on, ...(b.n ? { n: b.n } : {}) }];
    else if (b.b === 'revive' && b.how !== 'drop to 1') out.back = { how: b.how, ...(b.full ? { full: 1 } : {}) };
    else if (b.b === 'kill' && b.below) out.under = [...(out.under || []), { below: b.below, on, ...(b.cond ? { cond: [].concat(b.cond) } : {}), ...(b.dur ? { dur: b.dur } : {}) }].sort((x, y) => x.below - y.below);
    else if (b.b === 'kill' && b.pool) out.pool = { dice: diceList(b.pool) || [], up: diceList(b.up) || [], ...(b.not ? { not: String(b.not).split(/\s*,\s*/) } : {}) };
    else if (b.b === 'condition' && b.wakes) out.wakes = 1;
    else if (b.b === 'trigger' && b.on === 'spell cast') out.counters = b.ft || 60;
  }
  if (s.roll && s.roll.below) out.gate = s.roll.below; // only a creature with this many hit points or fewer
  return out;
}
/** Using a spell again: when and how often; `use`, the rules of what it does then when that isn't what the cast did; `wpn`,
 *  the weapon it is (an attack block). */
const AGAIN_USE = ['save', 'half', 'atk', 'dmg', 'cond', 'cdur', 'ctill', 'also', 'rep', 'marks', 'land', 'area', 'up'];
function againRules(s, again) {
  const { save, half, sh, ft, from, hit, fail, sure, atk, grow, ...when } = again;
  delete when.b;
  const wpn = list(hit).find((x) => x && x.b === 'attack');
  if (wpn) return { ...when, wpn: { ...wpn } };
  if (!list(hit).length && !list(fail).length) return when;
  const R = spellRules({ ...s, roll: { ...(save ? { save, half: !!half } : sure ? {} : { attack: atk || (s.roll || {}).attack }) }, scale: grow ? { slot: { dice: diceList(grow), per: 'dmg', every: 1 } } : {}, hit, fail, save: [], always: [], area: sh ? { sh, ft, w: 5, from: from || 'self' } : undefined });
  return { ...when, use: Object.fromEntries(AGAIN_USE.filter((k) => k in R).map((k) => [k, R[k]])) };
}

/** The rules a spell slot gives (the fields rules/slots.js SPELL_RULES and SPELL_AREA). */
function spellRules(s) {
  const R = s.roll || {};
  const leap = blocksOf(s).find((x) => x && x.b === 'damage' && x.near); // on another creature beside the target (Green-Flame Blade)
  const dmg = blocksOf(s).find((x) => x && x.b === 'damage' && !x.near) || null;
  const heal = first(s, 'heal');
  const temp = first(s, 'tempHP');
  const cond = first(s, 'condition');
  // the effect that is the spell itself (Bless, Slow): one that comes with a hit, or beside a condition, is among `marks`
  const main = first(s, 'buff');
  const buff = main && !(list(s.hit).includes(main) || (R.save && (cond || list(s.always).includes(main)))) ? main : null;
  const extra = first(s, 'damage.rider');
  const crit = first(s, 'crit');
  const smite = first(s, 'smite') || first(s, 'rider'); // the rider block is the upgraded smite
  const sc = s.scale || {};
  const more = others(s, 'damage', dmg).filter((x) => !x.near);
  const rep = repOf(s.fail) || repOf(s.hit) || repOf(s.always);
  const also = others(s, 'condition', cond).filter((x) => !x.self && x.cond !== cond.cond).map((x) => x.cond);
  const pool = (b) => ({ dice: dice(b), bonus: b.bonus || 0, mod: b.mod ? 1 : 0, ...(b.pool ? { pool: 1 } : {}) });
  return {
    lvl: s.level || 0,
    time: s.cast || '',
    range: (s.range && s.range.say) || '',
    dur: s.dur || '',
    conc: !!s.conc,
    rng: (s.range && s.range.ft) || (s.aim === 'point' && (blocksOf(s).find((x) => x && x.b === 'teleport') || {}).ft) || 0,
    save: R.save || '',
    atk: R.attack || '',
    dmg: dmg ? { n: dice(dmg).length, dice: dice(dmg), bonus: dmg.bonus || 0, type: dmg.type || '', ...grows(dmg), ...(dmg.self ? { self: 1, give: dmg.give || 0 } : {}), ...(dmg.low ? { low: dmg.low } : {}), ...(more.length ? { more: more.map(part) } : {}) } : null,
    ...(R.save && list(s.fail).some((b) => b.b === 'maxHP' && b.dealt) ? { drains: { until: list(s.fail).find((b) => b.b === 'maxHP' && b.dealt).until || '' } } : {}),
    ...(dmg && R.save && list(s.always).includes(dmg) ? { sure: 1 } : {}), // the save doesn't change the damage (Feeblemind)
    ...(leap ? { leap: { ...part(leap), ...grows(leap), ft: leap.near } } : {}),
    heal: heal ? pool(heal) : null,
    temp: temp ? { ...pool(temp), ...(temp.turns ? { turns: 1 } : {}) } : null,
    cond: cond ? cond.cond : '',
    ...((cond || buff || {}).dur ? { cdur: (cond || buff).dur } : {}),
    ...((cond || buff || {}).till ? { ctill: (cond || buff).till } : {}),
    ...(also.length ? { also } : {}),
    ...(rep ? { rep } : {}),
    ...moreRules(s, buff ? buff.look : ''),
    up: sc.slot ? JSON.parse(JSON.stringify(sc.slot)) : null,
    scale: sc.cantrip ? 'c' : '',
    half: !!R.half,
    buff: buff ? buff.look : '',
    ...(buff && buff.at ? { buffAt: buff.at } : {}),
    ...(R.max ? { multi: { n: R.max, again: R.same ? 1 : 0, ...(R.same ? { each: 1 } : {}), ...(R.near ? { near: R.near } : {}) } } : {}), // up to this many creatures
    ...(crit && crit.range ? { critOn: crit.range } : {}),
    ...(crit && crit.dice ? { critX: crit.dice } : {}),
    onHit: extra ? { dice: dice(extra), type: extra.type || '', ...(extra.what ? { what: extra.what } : {}), ...(extra.n ? { n: extra.n } : {}), ...(extra.hit ? { hit: 1 } : {}), ...(extra.once ? { once: 1 } : {}) } : null,
    smite: smite ? { dice: dice(smite), type: smite.type || '', save: smite.save || '', cond: smite.cond || '', ...(smite.what ? { what: smite.what } : {}), ...(smite.push ? { push: smite.push } : {}), ...(smite.hit ? { hit: smite.hit } : {}) } : null,
    area: s.area ? { ...s.area } : null,
    ...('aim' in s ? { aim: s.aim || '' } : {}), // no aim in the slot keeps the one spellInfo works out (Produce Flame)
  };
}

/** What makes damage grow by itself: the spellcasting modifier, more dice at higher character levels. */
const grows = (b) => ({ ...(b.mod ? { mod: 1 } : {}), ...(b.n ? { by: b.n } : {}) });
const part = (b) => ({ dice: dice(b), bonus: b.bonus || 0, type: b.type || '' });
/** "2d8 + 8 bludgeoning + 1d6 fire", as monster stat blocks write it. */
export function damageSay(parts) {
  return parts.map((p) => {
    const d = diceText(p.dice).replace(/\+/g, ' + ');
    const b = p.bonus ? (d ? (p.bonus > 0 ? ` + ${p.bonus}` : ` - ${-p.bonus}`) : String(p.bonus)) : '';
    return `${d}${b}${p.type ? ' ' + p.type : ''}`.trim();
  }).join(' + ');
}

// What a monster's hit or failed save does besides its damage and first condition (blocks the DM table
// carries out in dm-riders.js: more conditions, a grapple's escape DC, damage each turn, a pull; the rest become notes)
const FX = (L) => L.filter((x) => x && !['damage', 'alt', 'save', 'save.repeat', 'drain', 'split'].includes(x.b));
const OWN = ['ac', 'heal', 'end', 'invisible']; // what an action does for itself or an ally
/** The block that heals it by the damage it deals (a vampire's bite), as { type, half }. */
const drainOf = (L) => {
  const d = L.find((x) => x && x.b === 'drain');
  return d ? { drain: { type: d.type || '', half: !!d.half } } : {};
};
/** A save block as a monster's rider: { dc, a, cond, also, dmg, half, dur, at0, fx, esc, held } (held: conditions that end when it breaks free, DC esc). */
function rider(sv) {
  const fail = list(sv.fail);
  const c = fail.find((x) => x.b === 'condition');
  const out = { dc: sv.dc, a: sv.a, cond: c ? c.cond : '', dmg: fail.filter((x) => x.b === 'damage').map(part), half: !!sv.half, dur: sv.dur || 0 };
  if (c && c.dur) out.cdur = c.dur;
  if (c && c.till) out.ctill = c.till;
  const also = fail.filter((x) => x.b === 'condition' && x !== c).map((x) => x.cond);
  if (also.length) out.also = also;
  if (c && c.wakes) out.wakes = 1;
  const marks = fail.filter((x) => x.b === 'buff' && x.look).map(markOf); // slowed: the same save ends it
  if (marks.length) out.marks = marks;
  const fx = FX(fail).filter((x) => x !== c && x.b !== 'condition' && !(x.b === 'buff' && x.look));
  if (fx.length) out.fx = fx;
  if (sv.not) out.not = sv.not;
  if (sv.at0) out.at0 = sv.at0;
  if (list(sv.pass).length) out.pass = list(sv.pass); // what a successful save does
  Object.assign(out, drainOf(fail));
  if (repOf(fail)) out.rep = repOf(fail);
  const held = fail.filter((x) => x.b === 'condition' && x.escape);
  if (held.length) Object.assign(out, { esc: held[0].escape, held: held.map((x) => x.cond) });
  return out;
}
/** What an action picks from: rolled rays (a beholder's eyes: `each`, `n` of them) or the DM's pick (a sphinx's roars). */
function picksOf(s) {
  const c = list(s.always).find((x) => x && x.b === 'choose' && list(x.with).length);
  if (!c) return null;
  const names = String(c.of || '').split(';').map((x) => x.trim());
  return { ...(c.each ? { rays: c.n || 1 } : {}), picks: c.with.map((b, i) => ({ n: names[i] || String(i + 1), rider: rider(b) })) };
}

/**
 * The rules a monster action's slot gives (rules/slots.js MONSTER_RULES). An attack's hit list holds its damage, any
 * other damage it can do instead (alt) and its rider (a save block); an area save's roll is the save itself, with what
 * a failed save does in its fail list; anything else is in its always list: what needs no save (engulfed: blinded and
 * restrained), other actions it uses (invoke), a choice of saves (choose), notes for when it is used.
 */
function monsterRules(s) {
  const R = s.roll || {};
  const always = list(s.always).filter(Boolean);
  const own = R.attack ? list(s.hit) : R.save ? [] : always;
  const parts = own.filter((x) => x.b === 'damage').map(part);
  const nested = own.find((x) => x.b === 'save');
  const out = {
    hit: R.attack ? R.bonus : null,
    dmg: s.dmgSay !== undefined ? s.dmgSay : damageSay(parts),
    parts,
    rider: nested ? rider(nested) : R.save ? rider({ dc: R.dc, a: R.save, half: R.half, dur: R.dur, at0: R.at0, fail: s.fail, pass: s.save }) : null,
    area: s.area ? { ...s.area } : null,
    aim: s.aim || '',
    rng: (s.range && s.range.ft) || 0,
    lng: (s.range && s.range.long) || 0,
    ranged: R.attack === 'r',
  };
  const saves = !R.attack && out.rider;
  const compel = always.filter((x) => x.b === 'compel');
  if (saves && compel.length) out.rider.fx = [...list(out.rider.fx), ...compel]; // only on a failed save
  const on = FX(own).filter((x) => x.b !== 'crit' && !(own === always && OWN.includes(x.b)) && (R.attack || !(['note', 'choose', 'invoke'].includes(x.b) || (saves && x.b === 'compel'))));
  if (on.length) out.on = on; // grappled (escape DC), restrained, damage each turn, a pull, notes
  Object.assign(out, drainOf(own));
  const crit = own.find((x) => x.b === 'crit' && x.dice > 0);
  if (crit) out.critX = crit.dice; // the balor's longsword: its dice once more on a critical hit
  const alts = own.filter((x) => x.b === 'alt').map((x) => ({ i: x.i, when: x.when, part: part(x) }));
  if (alts.length) out.alts = alts;
  if (R.save) {
    out.save = R.save;
    out.dc = R.dc;
  }
  const notes = always.filter((x) => x.b === 'note' && x.say).map((x) => x.say);
  if (notes.length) out.notes = notes;
  // what it does for itself or an ally: a reaction's AC, a healing touch and what that ends, turning invisible
  const ac = always.find((x) => x.b === 'ac' && x.bonus);
  if (ac) out.parry = { n: ac.bonus, ...(ac.ally ? { ally: ac.ally } : {}) };
  const heal = always.find((x) => x.b === 'heal');
  if (heal) out.heal = [dice(heal)[0] || 0, heal.bonus || 0, dice(heal).length];
  const ends = always.filter((x) => x.b === 'end').flatMap((x) => endWords(x.what));
  if (ends.length) out.ends = ends;
  const gone = always.find((x) => x.b === 'invisible');
  if (gone) out.vanish = gone.greater ? 'stays' : 'until it acts';
  const uses = always.find((x) => x.b === 'invoke');
  if (uses) out.refs = String(uses.slots || '').split(';').map((x) => x.trim()).filter(Boolean);
  Object.assign(out, picksOf(s));
  // a creature that moves itself at once: the bar asks for the spot and the table's castFor carries it out, as for a spell
  const tele = always.find((x) => x.b === 'teleport' && x.ft);
  if (tele) out.info = { n: s.name, lvl: 0, dur: '', feat: 1, tele: { ft: tele.ft, who: tele.who || 'self', on: 'always' } };
  return out;
}

/** The rules a slot gives the table, or null for a slot whose `for` the table doesn't read this way (book slots). */
export function rulesOf(s) {
  if (!s || typeof s !== 'object') return null;
  if (s.for === 'spell') return spellRules(s);
  if (s.for === 'monster') return monsterRules(s);
  if (s.for === 'action') return actionRules(s);
  return null;
}
