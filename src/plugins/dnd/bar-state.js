// TM1.0.2: the Action bar's shared state, split out of action-bar.js (which was at the 800-line limit) so the bar's
// parts — action-bar.js (the bar itself), bar-flow.js (what a click does), bar-more.js (contests, several targets, heals,
// smites), reactions.js — share it without importing each other in a circle. action-bar.js fills in BAR at start.
export const B = {
  role: '', el: null, tab: 'a', turnKey: '', srd: [], mon: new Map(), next: null, warned: '', sheetOf: null, toDm: null, armed: null, pend: new Map(),
  power: false, queued: null, seen: null, seenKey: '', rules: null, presets: [],
  actAs: '', // TM1.0.2 (item 17, DM): the creature the DM acts as (a monster, an NPC or a player's character), or ''
  playing: new Set(), // TM1.0.2 (item 17, DM): players' characters the DM plays while their player is away (their turns jump here)
  queue: [], // TM1.0.2: what to do next once this attack is settled (Multiattack's chain, Scorching Ray's rays…)
  smite: null, // TM1.0.2: a smite spell waiting for the next weapon hit ({ n, dice, type, save, cond })
  // TM1.17.0 (K1): the DM's D&D rules (Settings → Rules), sent to the players with their sheet: drinking a potion
  // (b bonus action, a action, f free), Shove as a bonus action for everyone, grapple/shove/escape as contested checks
  house: { potion: 'b', shove: 1, contest: 1, ds: 0, ammo: 0, fin: 1, endq: 1 },
  once: {}, // TM1.13.0: slot id → the turn its once-a-turn rider was used in (Sneak Attack, Divine Strike…)
};
// the DM table's side (dm-play.js fills it in on the DM table; a player's page never loads that file)
export const DM = {};
export const setDmApi = (api) => Object.assign(DM, api);
// the bar's own functions (action-bar.js fills these in): actor, draw, patch, spend, payInfo, resRows, redraw
export const BAR = {};
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const nm = (t) => String((t && t.nm) || 'Someone').slice(0, 30);
export const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
const TYPES = /(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i;
/** The animation a slot plays: m melee, r ranged, t thrown, s spell (with its damage type); TM1.0.7: "@recipe" its slot's own. */
export const fxOf = (t) => {
  const own = t.anim && t.anim.use ? '@' + String(t.anim.use).slice(0, 20) : '';
  if (t.k === 'spell' || t.spellAtk) {
    const ty = (TYPES.exec(t.dmgText || t.dmg || '') || [])[1];
    return 's' + (ty ? ':' + ty.toLowerCase() : '') + own;
  }
  const mt = (t.parts || []).map((p) => p.type).find((y) => /^(acid|cold|fire|force|lig|nec|poi|psy|rad|thu)/.test(y)); // TM1.10.1 (S6): its colour
  return (t.ranged ? 'r' : 'm') + (mt ? ':' + mt : '') + own;
};
export const typeOf = (text) => ((TYPES.exec(text || '') || [])[1] || 'other').toLowerCase();
