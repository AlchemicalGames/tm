// @ts-check
// the Action bar's shared state, split out of action-bar.js (which was at the 800-line limit) so the bar's
// parts — action-bar.js (the bar itself), bar-flow.js (what a click does), bar-more.js (contests, several targets, heals,
// smites), reactions.js — share it without importing each other in a circle. action-bar.js fills in BAR at start.
export const B = {
  role: '', el: null, tab: 'a', turnKey: '', monKey: '', srd: [], mon: new Map(), next: null, warned: '', sheetOf: null, toDm: null, armed: null, pend: new Map(),
  power: false, queued: null, seen: null, seenKey: '', rules: null, presets: [],
  actAs: '', // the creature the DM acts as (a monster, an NPC or a player's character), or ''
  actWas: /** @type {string | null} */ (null), // who he acted as before he answered a reaction for somebody (action-bar.js actAs)
  playing: new Set(), // players' characters the DM plays while their player is away (their turns jump here)
  queue: [], // what to do next once this attack is settled (Multiattack's chain, Scorching Ray's rays…)
  smite: null, // a smite spell waiting for the next weapon hit ({ n, dice, type, save, cond })
  // the DM's D&D rules (Settings → Rules), sent to the players with their sheet: drinking a potion
  // (b bonus action, a action, f free), Shove as a bonus action for everyone, grapple/shove/escape as contested checks
  house: { potion: 'b', shove: 1, contest: 1, ds: 0, ammo: 0, fin: 1, endq: 1 },
  /** @type {{ k: string, s: Set<string> } | null} */
  struck: null,
  /** @type {Set<string> | 'all' | null} */
  acted: null,
  overTo: 5,
  hold: 0, // after a refresh, until when "no fight" may only mean that the turn order hasn't arrived yet (bar-kept.js)
  due: /** @type {any} */ (null), // a hit, or a save called, whose damage is still to roll (bar-flow.js; kept through a refresh)
  over: '', // the token whose next spell does the most damage (Overchannel)
  once: {}, // slot id → the turn its once-a-turn rider was used in (Sneak Attack, Divine Strike…)
};
// ---- who struck at whom with a melee attack this turn, on this screen (Mobile), and who has had a turn in this fight's first round
export function strike(from, to) {
  if (!B.struck || B.struck.k !== B.turnKey) B.struck = { k: B.turnKey, s: new Set() };
  B.struck.s.add(from + '>' + to);
}
export const hasStruck = (from, to) => !!B.struck && B.struck.k === B.turnKey && B.struck.s.has(from + '>' + to);
/** What a monster has spent this turn (action, bonus, reaction, feet moved, dashes, limited uses), made when it hasn't acted yet. */
export function stateOf(t) {
  if (!B.mon.has(t.id)) B.mon.set(t.id, { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, rs: {} });
  return B.mon.get(t.id);
}
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
/** What a creature with a stat block swings a weapon with, as a character's sheet says it: its scores and its proficiency. */
export function arms(m) {
  return m && m.ab ? { ab: Object.fromEntries(AB.map((k, i) => [k, m.ab[i]])), prof: m.pb || 2 } : {};
}
/** A turn starts (action-bar.js): null out of a fight. `before`: those the DM table's order has had already (a page opened again mid-round). */
export function turnSeen(F, before = []) {
  B.acted = !F.on ? null : F.round > 1 ? 'all' : new Set([...(B.acted instanceof Set ? B.acted : []), ...before, F.cur]);
}
/** What an attack on this creature is against, for the effects that ask (blocks/fx.js fits `about`): 'surprised', 'not acted'. */
export const aboutFoe = (t) => [t && (t.cond || []).includes('surprised') ? 'surprised' : '', t && B.acted instanceof Set && !B.acted.has(t.id) ? 'not acted' : ''].filter(Boolean).join(',');
// the DM table's side (dm-play.js fills it in on the DM table; a player's page never loads that file)
export const DM = {};
export const setDmApi = (api) => Object.assign(DM, api);
// the bar's own functions (action-bar.js fills these in): actor, draw, patch, spend, payInfo, resRows, redraw
export const BAR = {};
export const nm = (t) => String((t && t.nm) || 'Someone').slice(0, 30);
export const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const TYPES = /(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i;
/** The animation a slot plays: m melee, r ranged, t thrown, s spell (with its damage type); "@recipe" its slot's own. */
export const fxOf = (t) => {
  const own = t.anim && t.anim.use ? '@' + String(t.anim.use).slice(0, 20) : '';
  if (t.k === 'spell' || t.spellAtk) {
    const ty = (TYPES.exec(t.dmgText || t.dmg || '') || [])[1];
    return 's' + (ty ? ':' + ty.toLowerCase() : '') + own;
  }
  const mt = (t.parts || []).map((p) => p.type).find((y) => /^(acid|cold|fire|force|lig|nec|poi|psy|rad|thu)/.test(y)); // its colour
  return (t.ranged ? 'r' : 'm') + (mt ? ':' + mt : '') + own;
};
/** How a hit with it is dealt, without the animation: m melee, r ranged, s spell. */
export const howOf = (t) => fxOf(t)[0];
export const typeOf = (text) => ((TYPES.exec(text || '') || [])[1] || 'other').toLowerCase();
