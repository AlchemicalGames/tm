// Items and effects that set or raise an ability score while they are worn or last (Belt of Giant Strength, Headband of
// Intellect, Ioun stones, a giant strength potion): the character as they are now, worked out from the sheet and never saved
// back to it. Everything that follows from a score moves by the change in its modifier, so what the sheet knows and the app
// doesn't (a feat, a magic weapon) stays counted. Pure functions.
import { mod } from '../core/ability.js';
import { active } from './blocks/fx.js';
import { SKILLS, classLevel } from './character.js';
import { acFrom, itemsOf, startSet } from './gear.js';

const DONE = new WeakSet(); // characters already worked out: asking again changes nothing
const MEMO = new WeakMap(); // a character → its last answer, while what it wears stays the same

/** What changes its scores now: [{ a, set } | { a, n }], and { prof } for a proficiency bonus (Ioun Stone of Mastery). */
function changes(c, t) {
  const out = [];
  for (const [, e] of active(t)) for (const b of e.has || []) {
    if (!b) continue;
    const plus = b.b === 'stat' && !b.set && b.n;
    const prof = b.b === 'bonus' && b.what === 'proficiency bonus' && b.n;
    // a D&D Beyond sheet already counts the +2 of an item listed on it
    if ((plus || prof) && c.src === 'ddb-pdf' && (c.gear || []).some((g) => g.n.toLowerCase().includes(String(e.n || '?').toLowerCase()))) continue;
    if (b.b === 'stat' && b.a && b.set) out.push({ a: b.a, set: +b.set });
    else if (plus && b.a) out.push({ a: b.a, n: +b.n });
    else if (prof) out.push({ prof: +b.n });
  }
  return out;
}

const FINESSE = /\b(dagger|dart|rapier|scimitar|shortsword|whip)\b/i;
/** The abilities an attack row can use, the likeliest first. */
function abilitiesOf(c, w) {
  const text = `${w.n} ${w.notes || ''}`;
  if (/ammunition|\b(bow|longbow|shortbow|crossbow|sling|blowgun)\b/i.test(text)) return ['dex'];
  if (/finesse/i.test(text) || FINESSE.test(w.n) || (classLevel(c, 'monk') && /unarmed|quarterstaff|martial arts/i.test(text))) return ['str', 'dex'];
  return ['str'];
}
const bump = (dmg, by) => {
  const s = String(dmg || '');
  if (!by || !/\d/.test(s)) return s;
  const dice = /(\d*d\d+)(?:\s*([+−-])\s*(\d+))?/i.exec(s);
  if (!dice) return s.replace(/\d+/, (n) => String(Math.max(0, +n + by))); // an unarmed strike's flat damage
  const n = (dice[3] ? +dice[3] * (dice[2] === '+' ? 1 : -1) : 0) + by;
  return s.replace(dice[0], dice[1] + (n ? (n > 0 ? '+' : '-') + Math.abs(n) : ''));
};

/** The character `c` as it is while the token `t` wears and carries what it does (`sh`: its sheet state, for the armour). */
export function withScores(c, t, sh = (t && t.sh) || null) {
  if (!c || !c.ab || !t || DONE.has(c)) return c;
  const list = changes(c, t);
  if (!list.length) return c;
  const key = JSON.stringify([list, sh && sh.eq, sh && sh.gx]);
  const was = MEMO.get(c);
  if (was && was.key === key) return was.out;
  const ab = { ...c.ab };
  for (const x of list) if (x.n) ab[x.a] = Math.max(ab[x.a], Math.min(20, ab[x.a] + x.n));
  for (const x of list) if (x.set) ab[x.a] = Math.max(ab[x.a], x.set);
  const prof = list.reduce((s, x) => s + (x.prof || 0), 0);
  const d = Object.fromEntries(Object.keys(ab).map((a) => [a, mod(ab[a]) - mod(c.ab[a])]));
  const out = { ...c, ab, prof: (c.prof || 2) + prof, hp: Math.max(1, (c.hp || 1) + d.con * (c.lvl || 1)) };
  out.sv = Object.fromEntries(Object.entries(c.sv || {}).map(([a, v]) => [a, v + (d[a] || 0) + ((c.svp || []).includes(a) ? prof : 0)]));
  out.sk = { ...(c.sk || {}) };
  for (const [k, , a] of SKILLS) if (k in out.sk) out.sk[k] += d[a] + ((c.ske || []).includes(k) ? 2 * prof : (c.skp || []).includes(k) ? prof : 0);
  out.pas = { ...(c.pas || {}) };
  for (const [k, s] of [['per', 'perception'], ['ins', 'insight'], ['inv', 'investigation']]) if (k in out.pas) out.pas[k] += (out.sk[s] || 0) - ((c.sk || {})[s] || 0);
  out.init = (c.init || 0) + d.dex;
  const spellAb = c.sc && c.sc.ab ? String(c.sc.ab).toLowerCase() : '';
  if (c.sc) out.sc = { ...c.sc, dc: c.sc.dc ? c.sc.dc + (d[spellAb] || 0) + prof : 0, atk: c.sc.atk + (d[spellAb] || 0) + prof };
  const isSpell = new Set((c.spells || []).map((s) => s.n.toLowerCase()));
  out.atk = (c.atk || []).map((w) => {
    if (isSpell.has(w.n.toLowerCase())) return { ...w, hit: w.hit === null ? null : w.hit + (d[spellAb] || 0) + prof };
    const can = abilitiesOf(c, w);
    const best = (s) => Math.max(...can.map((a) => mod(s[a])));
    let by = best(ab) - best(c.ab);
    // another ability holds the weapon (a hexblade's Charisma): the numbers on the sheet say so
    const over = w.hit === null ? 0 : w.hit - (c.prof || 2);
    if (spellAb && !can.includes(spellAb) && over > best(c.ab) + 3 && over >= mod(c.ab[spellAb])) by = Math.max(d[spellAb], best(ab) - mod(c.ab[spellAb]), 0);
    return { ...w, hit: w.hit === null ? null : w.hit + by + prof, dmg: bump(w.dmg, by) };
  });
  const items = itemsOf(c, sh);
  const start = startSet(c, items);
  out.ac = (c.ac || 10) + acFrom(out, items, start).ac - acFrom(c, items, start).ac;
  DONE.add(out);
  MEMO.set(c, { key, out });
  return out;
}
