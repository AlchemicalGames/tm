// @ts-check
// What the traits in a stat block do at the table, read from their words: a burst when it dies, what touching it costs, a save
// (or damage) for whoever starts a turn near it, a charge's extra damage and save, sunlight. Pure; the DM table carries them
// out (plugins/dnd/dm-mon-traits.js). Traits that only change a roll are IDs in combat/features.js.
import { parseDamage } from './character.js';
import { saveRider } from './mon-fx.js';

/** @typedef {{ n?: string, t?: string, tr?: [string, string][], rx?: [string, string][] } | null | undefined} StatBlock */
/** @typedef {{ dice: number[], bonus: number, type: string }} Part */
/** Its traits; "5 ft." doesn't end a sentence. @returns {[string, string][]} */
const traits = (/** @type {StatBlock} */ m) => ((m && m.tr) || []).map(([n, t]) => [n, String(t).replace(/\bft\. (?=[a-z(])/g, 'ft ')]);
const plain = (/** @type {string} */ n) => String(n || '').replace(/\s*\(.*\)$/, '').trim();
const feet = (/** @type {string} */ t) => +((/within (\d+)[ -](?:feet|foot|ft)/i.exec(t) || /(\d+)-f(?:oo|ee)?t/i.exec(t) || [0, 0])[1]);
/** The damage a text names: "10 (3d6) fire damage", "5 necrotic damage". @returns {Part | null} */
function hurts(/** @type {string} */ text) {
  const m = /(\d+)(?:\s*\(([^)]*d[^)]*)\))?\s+(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage/i.exec(text);
  if (!m) return null;
  const d = m[2] ? parseDamage(m[2]) : { dice: [], bonus: +m[1] };
  return { dice: d.dice, bonus: d.bonus, type: m[3].toLowerCase() };
}

/** What happens when it dies, to everyone near it: { n, ft, rider } or null. @param {StatBlock} m */
export function burstOf(m) {
  for (const [n, text] of traits(m)) {
    if (!/^(?:when|if) (?:the |it |an? )?[\w' -]*?dies\b/i.test(text)) continue;
    const rider = saveRider(text);
    const ft = feet(text);
    if (rider && ft) return { n: plain(n), ft, rider };
  }
  return null;
}
/** What hitting it in melee, or touching it, costs: [{ n, ft, dmg }]. @param {StatBlock} m */
export function touchOf(m) {
  /** @type {{ n: string, ft: number, dmg: Part }[]} */
  const out = [];
  for (const [n, text] of traits(m)) {
    const s = text.split(/(?<=\.)\s+/).find((x) => /hits it with (?:a )?melee attack/i.test(x) && /\btakes\b/i.test(x));
    const dmg = s && hurts(s);
    if (dmg) out.push({ n: plain(n), ft: feet(String(s)) || 5, dmg });
  }
  return out;
}
/**
 * What comes to a creature that starts its turn near it: a save (Stench), damage (an aura of fire), or a reaction it may
 * take (`react`: a mask, asked each time). `not`: the creature types it passes over.
 * `own`: it comes at the start of the monster's turn instead, to everyone near it.
 * @param {StatBlock} m @returns {{ n: string, ft: number, rider: any, dmg: Part | null, react: boolean, own: boolean, say: string, not: string }[]}
 */
export function nearOf(m) {
  /** @type {{ n: string, ft: number, rider: any, dmg: Part | null, react: boolean, own: boolean, say: string, not: string }[]} */
  const out = [];
  const read = (/** @type {string} */ n, /** @type {string} */ text, /** @type {boolean} */ react) => {
    if (!/\bstarts its turn (?:within|there)|start of (?:its|each of [\w' -]+) turns?, each creature within/i.test(text) && !/each creature within \d+ (?:feet|ft)[^.]*takes [^.]*at the start of its turn/i.test(text)) return;
    const ft = feet(text);
    // the save's own words: not whether the monster is up to it, nor how long a success makes it immune
    const rider = /** @type {any} */ (saveRider(text.replace(/ if (?:the |it |its )[^.,]*?incapacitated[^.,]*/i, '').split(/(?<=\.)\s+/).filter((x) => !/immune to/i.test(x)).join(' ')));
    if (rider && rider.cond && !rider.dur && /until the start of its next turn/i.test(text)) Object.assign(rider, { dur: 6, ctill: 'start of its next turn' });
    if (rider && /immune to (?:the|all|its|this)[^.]*for (?:24 hours|1 day)/i.test(text)) rider.pass = [{ b: 'immune', dur: 86400 }];
    else if (rider && /immune to [^.]*for (?:the next hour|1 hour)/i.test(text)) rider.pass = [{ b: 'immune', dur: 3600, ...(/immune to [^.]*\ball \w+/i.test(text) ? { of: (m && m.n) || '' } : {}) }];
    const dmg = rider ? null : hurts(text);
    if (!ft || !(rider || dmg)) return;
    const not = /isn['’]t an? ([\w ]+?)(?= (?:takes|and|that|must|who)\b)|other than an? ([\w ]+?) (?:that|who)|(?:any |each )?non-?(\w+)/i.exec(text);
    out.push({ n: plain(n), ft, rider, dmg, react, say: text, own: /at the start of each of (?:the|its) /i.test(text) && !/starts its turn/i.test(text), not: not ? String(not[1] || not[2] || not[3]).toLowerCase() : '' });
  };
  for (const [n, text] of traits(m)) read(n, text, false);
  for (const [n, text] of (m && m.rx) || []) read(n, text, true);
  return out;
}
/** Is this creature one its aura passes over ("a demon or undead", its own kind)? @param {{ not: string }} a @param {{ n?: string, t?: string } | null | undefined} who */
export const spared = (a, who) => !!a.not && a.not.split(/ or | and |, /).some((w) => w && `${(who && who.n) || ''} ${(who && who.t) || ''}`.toLowerCase().includes(w.trim()));

/**
 * What a run straight at a target adds to a hit: { n, ft (how far), with (the attack's name, '' for any), dmg, rider, then
 * (the attack it may make next as a bonus action) } or null.
 * @param {StatBlock} m
 */
export function chargeOf(m) {
  for (const [n, text] of traits(m)) {
    const run = /moves at least (\d+)[ -](?:feet|foot|ft\.?) straight toward/i.exec(text);
    if (!run) continue;
    const hit = /hits (?:it|the target|that target|a creature|that creature) with (?:an?|its) ([\w' -]+?)(?: attack)?(?: on the same turn| in the same turn|,|\.)/i.exec(text);
    const extra = /extra (\d+ \([^)]*\) \w+ damage)/i.exec(text) || /takes? an additional (\d+ \([^)]*\) \w+ damage)/i.exec(text);
    const then = /\bone (?:other |more )?(?:attack with its )?([\w' -]+?)(?: attack)?(?: against it)? as a bonus action/i.exec(text) || /another attack with its ([\w' -]+?) (?:against it )?as a bonus action/i.exec(text);
    const rider = /** @type {any} */ (saveRider(text));
    const push = /pushed (?:up to )?(\d+) (?:feet|ft)/i.exec(text);
    if (rider && push) rider.fx = [...(rider.fx || []), { b: 'forcedMove', ft: +push[1], dir: 'away' }];
    return { n: plain(n), ft: +run[1], with: hit ? hit[1].toLowerCase() : '', dmg: extra ? hurts(extra[1]) : null, rider, then: then ? then[1].toLowerCase() : '' };
  }
  return null;
}
/** Is this attack the one its charge is about? "a gore attack" and Gore; "a claw" and Claws; "a melee attack" and any. @param {{ with: string }} c @param {{ n: string, ranged?: boolean, hit?: number | null }} t */
export function chargesWith(c, t) {
  if (t.ranged || t.hit === undefined || t.hit === null) return false;
  if (!c.with || /melee|weapon|^attack$/.test(c.with)) return true;
  const one = (/** @type {string} */ s) => s.toLowerCase().replace(/\s*\(.*$/, '').replace(/(?:es|s)$/, '');
  return one(t.n) === one(c.with) || one(t.n).includes(one(c.with));
}
/** Did it come at least `ft` closer to the target this turn? `from`: where the turn began; gap: feet between two creatures. @param {number} was @param {number} now @param {number} ft */
export const ranAt = (was, now, ft) => was - now >= ft;
/** Damage it takes when it starts its turn in sunlight (a vampire's 20 radiant), or null. @param {StatBlock} m */
export function sunHurts(m) {
  for (const [n, text] of traits(m)) {
    const s = text.split(/(?<=\.)\s+/).find((x) => /starts its turn in sunlight/i.test(x));
    const dmg = s && hurts(s);
    if (dmg) return { n: plain(n), dmg };
  }
  return null;
}
