// What a monster's text says about its other actions: a legendary action that uses one of them ("makes one tail
// attack", "one attack with its rotting fist or uses its Dreadful Glare"), and the traits the table acts on
// (Regeneration, Undead Fortitude). Pure functions.

const bare = (n) => String(n || '').toLowerCase().replace(/\s*\(.*\)$/, '').trim();
const one = (n) => bare(n).replace(/(?:es|s)$/, '');
const same = (a, b) => bare(a) === bare(b) || one(a) === one(b) || bare(a).replace(/s$/, '') === bare(b).replace(/s$/, '');

/**
 * The actions a text says it uses, in its order: ['Tentacle', 'Fling'] ([] when it names none).
 * @param {string} text @param {{ n: string, atk: boolean }[]} acts its actions; `atk`: an attack roll
 */
export function refsOf(text, acts) {
  const t = String(text || '');
  if (!/^[^.]*?\b(?:makes|uses) (?:an? |one |its |[A-Z])/.test(t)) return []; // ("uses Lightning Storm")
  if (/\bmakes one attack\.?$/i.test(t.trim())) return acts.filter((a) => a.atk).map((a) => a.n);
  const out = [];
  const add = (name, atk) => {
    const a = acts.find((x) => (!atk || x.atk) && same(x.n, name));
    if (a && !out.includes(a.n)) out.push(a.n);
  };
  // "one random eye ray" is the action that rolls them
  const said = t.split('.')[0].replace(/^.*?\b(?=(?:makes|uses) )/i, '').replace(/\bone random\b/i, 'its');
  for (const p of said.split(/\s+or\s+/i)) {
    const m = /^(?:makes )?(?:an? |one )?attack with (?:its|his|her|their) ([\w' -]+)$/i.exec(p) || /^(?:makes )?(?:an? |one )?([\w' -]+?) attack$/i.exec(p) || /^makes (?:an? |one )([\w' -]+)$/i.exec(p);
    if (m) add(m[1], true);
    else {
      const u = /^uses (?:its |an? |one )?([\w' -]+)$/i.exec(p);
      if (u) add(u[1], false);
    }
  }
  return out;
}

const DTYPE = /acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder/gi;
/** @typedef {{ tr?: [string, string][] } | null | undefined} StatBlock */
const trait = (/** @type {StatBlock} */ m, /** @type {RegExp} */ re) => ((m && m.tr) || []).find(([n]) => re.test(n));
/**
 * Regeneration: { n: hit points at the start of its turn, stop: the damage types that stop it for a turn, up: only while
 * it has a hit point left, unless: what else stops it (the DM's to see) }, or null.
 * @param {StatBlock} m
 */
export function regenOf(m) {
  const tr = trait(m, /^regeneration/i);
  const n = tr && /regains (\d+) hit points/i.exec(tr[1]);
  if (!tr || !n) return null;
  const stops = tr[1].split(/(?<=[.;])\s+/).filter((s) => /\bdamage\b/i.test(s)).join(' ');
  return { n: +n[1], stop: [...new Set((stops.match(DTYPE) || []).map((x) => x.toLowerCase()))], up: /at least 1 hit/i.test(tr[1]), unless: /sunlight or running water/i.test(tr[1]) ? 'in sunlight or running water' : '' };
}
/** Undead Fortitude: a Constitution save (DC 5 + the damage) for 1 hit point instead of 0. @param {StatBlock} m */
export const fortitudeOf = (m) => !!trait(m, /^undead fortitude/i);
