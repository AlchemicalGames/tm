// TM1.0.8: from a slot's effect blocks to the rules the table works from. A slot says what it does as blocks (a hit
// list holding damage, a save holding a condition…); the bar, the aiming and the DM's rolls read the same rules
// they always have, made here from those blocks. The DM still decides every result. Pure functions.
import { diceList, diceText } from './dice.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** Every block in a slot's result lists, in order: hit, fail, save, always. */
export const blocksOf = (s) => [...list(s.hit), ...list(s.fail), ...list(s.save), ...list(s.always)];
const first = (s, b) => blocksOf(s).find((x) => x && x.b === b) || null;
const dice = (b) => diceList(b.dice) || [];

/** The rules a spell slot gives (the fields rules/slots.js SPELL_RULES and SPELL_AREA). */
function spellRules(s) {
  const R = s.roll || {};
  const dmg = first(s, 'damage');
  const heal = first(s, 'heal');
  const temp = first(s, 'tempHP');
  const cond = first(s, 'condition');
  const buff = first(s, 'buff');
  const extra = first(s, 'damage.rider');
  const smite = first(s, 'smite');
  const sc = s.scale || {};
  const pool = (b) => ({ dice: dice(b), bonus: b.bonus || 0, mod: b.mod ? 1 : 0, ...(b.pool ? { pool: 1 } : {}) });
  return {
    lvl: s.level || 0,
    time: s.cast || '',
    range: (s.range && s.range.say) || '',
    dur: s.dur || '',
    conc: !!s.conc,
    rng: (s.range && s.range.ft) || 0,
    save: R.save || '',
    atk: R.attack || '',
    dmg: dmg ? { n: dice(dmg).length, dice: dice(dmg), bonus: dmg.bonus || 0, type: dmg.type || '' } : null,
    heal: heal ? pool(heal) : null,
    temp: temp ? pool(temp) : null,
    cond: cond ? cond.cond : '',
    up: sc.slot ? JSON.parse(JSON.stringify(sc.slot)) : null,
    scale: sc.cantrip ? 'c' : '',
    half: !!R.half,
    buff: buff ? buff.look : '',
    onHit: extra ? { dice: dice(extra), type: extra.type || '' } : null,
    smite: smite ? { dice: dice(smite), type: smite.type || '', save: smite.save || '', cond: smite.cond || '' } : null,
    area: s.area ? { ...s.area } : null,
    aim: s.aim || '',
  };
}

const part = (b) => ({ dice: dice(b), bonus: b.bonus || 0, type: b.type || '' });
/** "2d8 + 8 bludgeoning + 1d6 fire", as monster stat blocks write it. */
export function damageSay(parts) {
  return parts.map((p) => {
    const d = diceText(p.dice).replace(/\+/g, ' + ');
    const b = p.bonus ? (d ? (p.bonus > 0 ? ` + ${p.bonus}` : ` - ${-p.bonus}`) : String(p.bonus)) : '';
    return `${d}${b}${p.type ? ' ' + p.type : ''}`.trim();
  }).join(' + ');
}

/** A save block as a monster's rider: { dc, a, cond, dmg, half, dur, at0 }. */
function rider(sv) {
  const fail = list(sv.fail);
  const c = fail.find((x) => x.b === 'condition');
  const out = { dc: sv.dc, a: sv.a, cond: c ? c.cond : '', dmg: fail.filter((x) => x.b === 'damage').map(part), half: !!sv.half, dur: sv.dur || 0 };
  if (sv.at0) out.at0 = sv.at0;
  return out;
}

/**
 * The rules a monster action's slot gives (rules/slots.js MONSTER_RULES). An attack's hit list holds its damage, any
 * other damage it can do instead (alt) and its rider (a save block); an area save's roll is the save itself, with what
 * a failed save does in its fail list; anything else is in its always list.
 */
function monsterRules(s) {
  const R = s.roll || {};
  const own = R.attack ? list(s.hit) : R.save ? [] : list(s.always);
  const parts = own.filter((x) => x.b === 'damage').map(part);
  const nested = own.find((x) => x.b === 'save');
  const out = {
    hit: R.attack ? R.bonus : null,
    dmg: s.dmgSay !== undefined ? s.dmgSay : damageSay(parts),
    parts,
    rider: nested ? rider(nested) : R.save ? rider({ dc: R.dc, a: R.save, half: R.half, dur: R.dur, at0: R.at0, fail: s.fail }) : null,
    area: s.area ? { ...s.area } : null,
    aim: s.aim || '',
    rng: (s.range && s.range.ft) || 0,
    lng: (s.range && s.range.long) || 0,
    ranged: R.attack === 'r',
  };
  const alts = own.filter((x) => x.b === 'alt').map((x) => ({ i: x.i, when: x.when, part: part(x) }));
  if (alts.length) out.alts = alts;
  if (R.save) {
    out.save = R.save;
    out.dc = R.dc;
  }
  return out;
}

/** The rules a standard action's slot gives (Dash, Grapple, Help…). */
function actionRules(s) {
  const out = {};
  if (s.aim) out.aim = s.aim;
  if (s.range && s.range.ft) out.rng = s.range.ft;
  for (const b of blocksOf(s)) {
    if (b.b === 'speed' && b.dash) out.dash = 1;
    else if (b.b === 'disengage') out.dis = 1;
    else if (b.b === 'contest') out.contest = b.what;
    else if (b.b === 'check') {
      out.chk = b.skill;
      if (b.or) out.chk2 = b.or;
    } else if (b.b === 'buff') out.give = b.look;
    else if (b.b === 'condition' && b.self) out.self = b.cond;
    else if (b.b === 'note') {
      if (b.tell) out.nomech = 'tell';
      if (b.say) out.ann = b.say;
    } else if (b.b === 'item' && b.potion) out.potion = 1;
  }
  if (s.replacesAttack) out.atk = 1;
  // the order the bar's code has always had them in
  const ORDER = ['dash', 'dis', 'aim', 'rng', 'contest', 'atk', 'nomech', 'ann', 'give', 'chk', 'self', 'chk2', 'potion'];
  return Object.fromEntries(ORDER.filter((k) => k in out).map((k) => [k, out[k]]));
}

/** The rules a slot gives the table, or null for a slot whose `for` the table doesn't read this way (book slots). */
export function rulesOf(s) {
  if (!s || typeof s !== 'object') return null;
  if (s.for === 'spell') return spellRules(s);
  if (s.for === 'monster') return monsterRules(s);
  if (s.for === 'action') return actionRules(s);
  return null;
}
