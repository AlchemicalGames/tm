// @ts-check
// What the traits in a stat block do at the table, read from their words: a burst when it dies, what touching it costs, a save
// (or damage) for whoever starts a turn near it, a charge's extra damage and save, sunlight. Pure; the DM table carries them
// out (plugins/dnd/dm-mon-traits.js, dm-mon-hits.js). Traits that only change a roll are IDs in combat/features.js.
import { parseDamage } from './character.js';
import { isKind, saveRider } from './mon-fx.js';
import { diceList } from './blocks/dice.js';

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
 * take (`react`: a mask, asked each time). `not`: the creature types it passes over, `only`: the only ones it touches,
 * `foes`: only the other side. `own`: it comes at the start of the monster's turn instead, to everyone near it.
 * After a failed save: `table`, what a d8 rolled then means; `hurt`, damage rolled for whoever didn't fail it badly.
 * `per`: one save however many of its kind are near, its damage once for each.
 * @typedef {{ to: number, say: string }[]} Table
 * @typedef {{ n: string, ft: number, rider: any, dmg: Part | null, react: boolean, own: boolean, say: string, not: string, only: string, foes: boolean, table: Table | null, hurt: Part | null, per: boolean }} Near
 * @param {StatBlock} m @returns {Near[]}
 */
export function nearOf(m) {
  /** @type {Near[]} */
  const out = [];
  const read = (/** @type {string} */ n, /** @type {string} */ text, /** @type {boolean} */ react) => {
    if (!/\bstarts its turn (?:within|there|in that area)|start of (?:its|each of [\w' -]+) turns?, each creature within/i.test(text) && !/each creature within \d+ (?:feet|ft)[^.]*takes [^.]*at the start of its turn/i.test(text)) return;
    const ft = feet(text);
    // the save's own words: not whether the monster is up to it, nor how long a success makes it immune
    const rider = /** @type {any} */ (saveRider(text.replace(/,? (?:if|unless) (?:the |it |its )[^.,]*?incapacitated[^.,]*/i, '').split(/(?<=\.)\s+/).filter((x) => !/immune (?:to|for)/i.test(x)).join(' ')));
    if (rider && rider.cond && !rider.dur && /until the start of its next turn/i.test(text)) Object.assign(rider, { dur: 6, ctill: 'start of its next turn' });
    if (rider && /immune (?:to (?:the|all|its|this)[^.]*)?for (?:the next )?(?:24 hours|1 day)/i.test(text)) rider.pass = [{ b: 'immune', dur: 86400, ...(/the effect ends for it/i.test(text) ? { over: true } : {}) }];
    else if (rider && /immune to [^.]*for (?:the next hour|1 hour)/i.test(text)) rider.pass = [{ b: 'immune', dur: 3600, ...(/immune to [^.]*\ball \w+/i.test(text) ? { of: (m && m.n) || '' } : {}) }];
    if (rider && /speed reduced to 0/i.test(text)) (rider.marks ||= []).push({ c: 'rooted', dur: 6, till: 'start of its next turn' });
    if (rider && /on a fail(?:ure|ed save)[^.]*can['’]t take reactions until/i.test(text)) (rider.marks ||= []).push({ c: 'noreact', dur: 6, till: 'start of its next turn' });
    const table = rider && tableIn(text);
    if (table) rider.fx = null; // the die says it
    // "Failing by 5 or more drops the creature to 0 hit points; any other failure deals…"
    const drops = !!rider && /by 5 or more drops (?:the creature|it) to 0 hit points/i.test(text);
    if (drops) Object.assign(rider, { cond: '', dmg: [], fx: [{ b: 'worse', with: [{ b: 'kill', zero: true }] }] });
    const each = rider && /taking (\d+d\d+) (\w+) damage per (\w+) in range/i.exec(text);
    if (each) Object.assign(rider, { fx: null, dmg: [{ dice: diceList(each[1]), bonus: 0, type: each[2].toLowerCase() }] });
    const dmg = rider ? null : hurts(text);
    if (!ft || !(rider || dmg)) return;
    const not = /isn['’]t an? ([\w ]+?)(?= (?:takes|and|that|must|who)\b)|other than an? ([\w ]+?) (?:that|who)|creature \(not an? ([\w ]+?)\)|(?:any |each )?non-?(\w+)/i.exec(text);
    const only = /\b(?:any|each|an?) ((?:beast|humanoid|giant|dragon|undead|fiend|fey)(?: or (?:beast|humanoid|giant|dragon|undead|fiend|fey))*) (?:that|who|within)/i.exec(text);
    out.push({ n: plain(n), ft, rider, dmg, react, say: text, own: /at the start of each of (?:the|its) /i.test(text) && !/starts its turn/i.test(text), not: not ? String(not[1] || not[2] || not[3] || not[4]).toLowerCase() : '', only: only ? only[1].toLowerCase() : '', foes: /\bcreature hostile to\b/i.test(text), table, hurt: drops ? hurts(text) : null, per: !!each });
  };
  for (const [n, text] of traits(m)) read(n, text, false);
  for (const [n, text] of (m && m.rx) || []) read(n, text, true);
  return out;
}
/** Is this creature one its aura passes over ("a demon or undead", its own kind, any but a humanoid)? @param {{ not: string, only?: string }} a @param {{ n?: string, t?: string } | null | undefined} who */
export const spared = (a, who) => (!!a.not && isKind(a.not, who)) || (!!a.only && !isKind(a.only, who));
/** What a d8 rolled after the save means ("On a 1 to 4, the creature does nothing", "1–4 it does nothing"). @returns {Table | null} */
function tableIn(/** @type {string} */ text) {
  const at = /rolls? a d8\b/i.exec(text);
  if (!at) return null;
  const out = [...text.slice(at.index).matchAll(/(?:On a )?(\d) ?(?:to|or|[–-]) ?(\d),? (.+?)(?=,? (?:On a )?\d ?(?:to|or|[–-]) ?\d|\. |\.?$)/gi)].map((m) => ({ to: +m[2], say: m[3].replace(/\.$/, '') }));
  return out.length > 1 ? out : null;
}
/** The damage type that heals it instead (a golem's "Fire Absorption"), or ''. @param {StatBlock} m */
export function absorbs(m) {
  for (const [, text] of traits(m)) {
    const x = /subjected to (\w+) damage, it takes no damage and (?:instead )?regains/i.exec(text);
    if (x) return x[1].toLowerCase();
  }
  return '';
}
/**
 * Dice a hit may add, once a turn: { n, dmg, when }: 'ally' (one of its side within 5 ft of the target), 'sneak' (that, or
 * advantage), 'surprise' (a surprised creature), 'dive' (it flew down at it). `type` '' is the weapon's own.
 * @typedef {{ n: string, dmg: Part, when: 'ally' | 'sneak' | 'surprise' | 'dive' }} Extra
 * @param {StatBlock} m @returns {Extra[]}
 */
export function extrasOf(m) {
  /** @type {Extra[]} */
  const out = [];
  for (const [n, text] of traits(m)) {
    const when = /^martial advantage/i.test(n) ? 'ally' : /^sneak attack/i.test(n) ? 'sneak' : /^surprise attack/i.test(n) ? 'surprise' : /^dive attack/i.test(n) ? 'dive' : '';
    const x = when && /extra \d+ \(([^)]+)\)/i.exec(text);
    if (when && x) out.push({ n: plain(n), dmg: { ...parseDamage(x[1]), type: '' }, when });
  }
  return out;
}
/** Piercing hide: what it does at the start of its turn to whoever grapples it, { n, dmg } or null. @param {StatBlock} m */
export function thornsOf(m) {
  for (const [n, text] of traits(m)) {
    const dmg = /start of each of its turns[^.]*damage to any creature grappling it/i.test(text) && hurts(text);
    if (dmg) return { n: plain(n), dmg };
  }
  return null;
}
/**
 * An attack it may make with its reaction: { n, when: 'hit' (struck by a melee attack) | 'near' (a creature comes within `ft`),
 * ft, adv, text }, or null.
 * @param {StatBlock} m
 */
export function strikesBack(m) {
  for (const [n, text] of (m && m.rx) || []) {
    if (!/\bmakes? one [\w ]*attack against\b/i.test(text)) continue;
    const near = /enters a space within (\d+) (?:feet|ft)/i.exec(text);
    if (near) return { n: plain(n), when: /** @type {const} */ ('near'), ft: +near[1], adv: false, text };
    if (/^when (?:it is |it's )?hit by a melee attack/i.test(text)) return { n: plain(n), when: /** @type {const} */ ('hit'), ft: 5, adv: /with advantage/i.test(text), text };
  }
  return null;
}
/** Reactions beyond the usual one: 'turn' (one on every turn: a marilith), 'heads' (one more opportunity attack for each head after the first), or ''. @param {StatBlock} m */
export function moreReactions(m) {
  const all = [...traits(m), ...((m && m.rx) || [])].map(([, t]) => t).join(' ');
  return /one reaction on every turn/i.test(all) ? 'turn' : /extra reaction that can be used only for opportunity attacks/i.test(all) ? 'heads' : '';
}
/** A trait for the moment it drops to 0 hit points (a vampire's Misty Escape): [name, its first sentence], or null. @param {StatBlock} m @returns {[string, string] | null} */
export function atZeroOf(m) {
  const x = traits(m).find(([, t]) => /^when it drops to 0 hit points\b/i.test(t));
  return x ? [plain(x[0]), x[1].split(/(?<=\.)\s+/)[0]] : null;
}
/** What brings a creature to 0 hit points lets it do next (Rampage): its words, or ''. @param {StatBlock} m */
export const rampageOf = (m) => (traits(m).find(([n]) => /^rampage/i.test(n)) || ['', ''])[1];
/** The most damage it shrugs off at 0 hit points once a rest (a boar's Relentless), or 0. @param {StatBlock} m */
export function relentlessOf(m) {
  for (const [n, text] of traits(m)) {
    const x = /^relentless/i.test(n) && /takes (\d+) damage or less that would reduce it to 0/i.exec(text);
    if (x) return +x[1];
  }
  return 0;
}
/** Its heads (a hydra) or tentacles: { n: how many, what, cut: the damage in one turn that takes one, grows (heads for each one lost), stop: what keeps them from growing, heal: hit points for each }, or null. @param {StatBlock} m */
export function headsOf(m) {
  for (const [, text] of traits(m)) {
    const has = /\bhas (three|four|five|six|seven) (heads|tentacles)\b/i.exec(text);
    const cut = /takes (\d+) or more damage in (?:a single|one) turn, one (?:of its )?(?:heads?|tentacles?) dies/i.exec(text);
    if (!has || !cut) continue;
    const grow = /grows two heads for each/i.test(text);
    return { n: { three: 3, four: 4, five: 5, six: 6, seven: 7 }[has[1].toLowerCase()] || 5, what: has[2].toLowerCase(), cut: +cut[1], grows: grow ? 2 : 0, stop: (/unless it has taken (\w+) damage/i.exec(text) || ['', ''])[1].toLowerCase(), heal: +(/regains (\d+) hit points for each/i.exec(text) || [0, 0])[1], dies: /If all its heads die/i.test(text) };
  }
  return null;
}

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
    const bare = !extra && /extra \d+ \(([^)]+)\) damage/i.exec(text); // no type: the attack's own
    const then = /\bone (?:other |more )?(?:attack with its )?([\w' -]+?)(?: attack)?(?: against it)? as a bonus action/i.exec(text) || /another attack with its ([\w' -]+?) (?:against it )?as a bonus action/i.exec(text);
    const rider = /** @type {any} */ (saveRider(text));
    const push = /pushed (?:up to )?(\d+) (?:feet|ft)/i.exec(text);
    if (rider && push) rider.fx = [...(rider.fx || []), { b: 'forcedMove', ft: +push[1], dir: 'away' }];
    return { n: plain(n), ft: +run[1], with: hit ? hit[1].toLowerCase() : '', dmg: extra ? hurts(extra[1]) : bare ? { ...parseDamage(bare[1]), type: '' } : null, rider, then: then ? then[1].toLowerCase() : '' };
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
