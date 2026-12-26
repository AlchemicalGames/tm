// From the rules the table works from (a slot's `rules`) to effect blocks. Used by
// tools/make-book-monsters.mjs when it writes the book monsters' slots, and by the tests that check nothing is lost:
// read.js rulesOf(fromRules(slot)) gives back exactly the rules it was made from. Pure functions.
import { diceText } from './dice.js';
import { damageSay } from './read.js';

const dmgBlock = (p) => ({ b: 'damage', dice: diceText(p.dice), bonus: p.bonus || 0, type: p.type || '' });
const pool = (b, p) => ({ b, dice: diceText(p.dice), bonus: p.bonus || 0, ...(p.mod ? { mod: 1 } : {}), ...(p.pool ? { pool: 1 } : {}) });
const put = (out, k, v) => {
  if (v && (!Array.isArray(v) || v.length)) out[k] = v;
};

const WHEN = { start: 'start of its turn', dmg: 'when damaged', action: 'as an action' };
const repBlock = (r) => ({ b: 'save.repeat', ...(WHEN[r.when] ? { when: WHEN[r.when] } : {}), ...(r.then ? { ...(r.n > 1 ? { n: r.n } : {}), then: r.then, ...(r.tdur ? { lasts: r.tdur } : {}) } : {}), ...(r.dmg ? { fail: r.dmg.map(dmgBlock) } : {}) });
function spellBlocks(R) {
  const effects = [];
  if (R.dmg) effects.push(dmgBlock(R.dmg), ...(R.dmg.more || []).map(dmgBlock)); // every damage type
  if (R.heal) effects.push(pool('heal', R.heal));
  if (R.temp) effects.push(pool('tempHP', R.temp));
  if (R.cond) effects.push({ b: 'condition', cond: R.cond, ...(R.cdur ? { dur: R.cdur } : {}), ...(R.ctill ? { till: R.ctill } : {}) }, ...(R.also || []).map((cond) => ({ b: 'condition', cond })));
  if (R.buff) effects.push({ b: 'buff', look: R.buff });
  if (R.onHit) effects.push({ b: 'damage.rider', dice: diceText(R.onHit.dice), type: R.onHit.type || '' });
  if (R.rep) effects.push(repBlock(R.rep));
  if (R.smite) effects.push({ b: 'smite', dice: diceText(R.smite.dice), type: R.smite.type || '', save: R.smite.save || '', cond: R.smite.cond || '' });
  const out = {
    cast: R.time,
    range: { say: R.range, ft: R.rng },
    dur: R.dur,
  };
  put(out, 'aim', R.aim);
  if (R.area) out.area = { ...R.area };
  const roll = {};
  if (R.atk) roll.attack = R.atk;
  if (R.save) roll.save = R.save;
  if (R.half) roll.half = true;
  put(out, 'roll', Object.keys(roll).length ? roll : null);
  put(out, R.atk ? 'hit' : R.save ? 'fail' : 'always', effects);
  const sc = {};
  if (R.scale === 'c') sc.cantrip = true;
  if (R.up) sc.slot = JSON.parse(JSON.stringify(R.up));
  put(out, 'scale', Object.keys(sc).length ? sc : null);
  return out;
}

const drainBlock = (d) => ({ b: 'drain', ...(d.type ? { type: d.type } : {}), ...(d.half ? { half: true } : {}) });
function saveBlock(r) {
  const fail = [];
  const esc = (c) => ((r.held || []).includes(c) ? { escape: r.esc } : {});
  if (r.cond) fail.push({ b: 'condition', cond: r.cond, ...(r.cdur ? { dur: r.cdur } : {}), ...(r.ctill ? { till: r.ctill } : {}), ...(r.wakes ? { wakes: true } : {}), ...esc(r.cond) });
  for (const c of r.also || []) fail.push({ b: 'condition', cond: c, ...esc(c) });
  for (const p of r.dmg || []) fail.push(dmgBlock(p));
  for (const m of r.marks || []) fail.push({ b: 'buff', look: m.c });
  for (const b of r.fx || []) if (b.b !== 'compel') fail.push(JSON.parse(JSON.stringify(b)));
  if (r.rep) fail.push(repBlock(r.rep));
  if (r.drain) fail.push(drainBlock(r.drain));
  const out = { b: 'save', a: r.a, dc: r.dc };
  if (r.half) out.half = true;
  if (r.dur) out.dur = r.dur;
  if (r.not) out.not = r.not;
  if (r.at0) out.at0 = r.at0;
  out.fail = fail;
  if (r.pass) out.pass = JSON.parse(JSON.stringify(r.pass));
  return out;
}

function monsterBlocks(R) {
  const out = {};
  const range = {};
  if (R.rng) range.ft = R.rng;
  if (R.lng) range.long = R.lng;
  put(out, 'range', Object.keys(range).length ? range : null);
  put(out, 'aim', R.aim);
  if (R.area) out.area = { ...R.area };
  const own = (R.parts || []).map(dmgBlock);
  for (const a of R.alts || []) own.push({ ...dmgBlock(a.part), b: 'alt', i: a.i, when: a.when });
  if (R.drain) own.push(drainBlock(R.drain));
  if (R.hit !== null && R.hit !== undefined) {
    out.roll = { attack: R.ranged ? 'r' : 'm', bonus: R.hit };
    for (const b of R.on || []) own.push(JSON.parse(JSON.stringify(b)));
    if (R.critX) own.push({ b: 'crit', dice: R.critX });
    if (R.rider) own.push(saveBlock(R.rider));
    put(out, 'hit', own);
  } else if (R.save) {
    const sv = saveBlock(R.rider);
    out.roll = { save: R.save, dc: R.dc };
    if (sv.half) out.roll.half = true;
    if (sv.dur) out.roll.dur = sv.dur;
    if (sv.at0) out.roll.at0 = sv.at0;
    put(out, 'fail', sv.fail);
    if (sv.pass) out.save = sv.pass;
  } else {
    if (R.rider) own.push(saveBlock(R.rider));
    for (const b of R.on || []) own.push(JSON.parse(JSON.stringify(b)));
    if (R.parry) own.push({ b: 'ac', bonus: R.parry.n, ...(R.parry.ally ? { ally: R.parry.ally } : {}) });
    if (R.heal) own.push({ b: 'heal', dice: `${R.heal[2]}d${R.heal[0]}`, bonus: R.heal[1] });
    if (R.ends) own.push({ b: 'end', what: R.ends.join(', ') });
    if (R.vanish) own.push({ b: 'invisible', ...(R.vanish === 'stays' ? { greater: true } : {}) });
    if (R.refs) own.push({ b: 'invoke', slots: R.refs.join('; ') });
    if (R.picks) own.push({ b: 'choose', of: R.picks.map((p) => p.n).join('; '), with: R.picks.map((p) => saveBlock(p.rider)), ...(R.rays ? { each: true, n: R.rays } : {}) });
    put(out, 'always', own);
  }
  const compel = R.hit === null && R.rider ? (R.rider.fx || []).filter((b) => b.b === 'compel') : [];
  if (compel.length) out.always = [...(out.always || []), ...compel];
  if (R.notes) out.always = [...(out.always || []), ...R.notes.map((say) => ({ b: 'note', say }))];
  if (R.dmg !== damageSay(R.parts || [])) out.dmgSay = R.dmg;
  return out;
}

function actionBlocks(R) {
  const out = {};
  const effects = [];
  put(out, 'aim', R.aim);
  if (R.rng) out.range = { ft: R.rng };
  if (R.dash) effects.push({ b: 'speed', dash: 1 });
  if (R.dis) effects.push({ b: 'disengage' });
  if (R.contest) effects.push({ b: 'contest', what: R.contest });
  if (R.chk) effects.push({ b: 'check', skill: R.chk, ...(R.chk2 ? { or: R.chk2 } : {}) });
  if (R.give) effects.push({ b: 'buff', look: R.give });
  if (R.self) effects.push({ b: 'condition', cond: R.self, self: true });
  if (R.nomech || R.ann) effects.push({ b: 'note', ...(R.nomech === 'tell' ? { tell: true } : {}), ...(R.ann ? { say: R.ann } : {}) });
  if (R.potion) effects.push({ b: 'item', potion: 1 });
  if (R.atk) out.replacesAttack = true;
  put(out, 'always', effects);
  return out;
}

/** A slot in the old shape (with `rules`) in today's (with `for` and effect blocks). Fields it doesn't know are kept. */
export function fromRules(slot) {
  const { rules: R, ...rest } = slot;
  // a standard action with nothing to read (Dodge): the bar's own code does it
  if (!R || !Object.keys(R).length) return String(slot.id || '').startsWith('action.') ? { ...rest, for: 'action' } : rest;
  const isSpell = slot.kind === 'spell';
  const isMonster = !isSpell && 'hit' in R;
  const body = isSpell ? spellBlocks(R) : isMonster ? monsterBlocks(R) : actionBlocks(R);
  // identity first, then what it does, then its animation
  const { anim, ...who } = rest;
  return { ...who, for: isSpell ? 'spell' : isMonster ? 'monster' : 'action', ...body, ...(anim ? { anim } : {}) };
}
