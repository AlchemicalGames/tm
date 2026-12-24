// What tokens, conditions and spell areas can be: sizes, kinds, colours, the condition and effect markers, the area shapes
// and the ready-made spells; a token's initials. Plain data and small helpers with no imports, so the player's join card
// can use them before the table's code loads.

export const SZ_OPTS = [
  [0.5, 'Tiny'],
  [1, 'Small / Medium'],
  [2, 'Large'],
  [3, 'Huge'],
  [4, 'Gargantuan'],
];
/** Bloodied: marked so, or at half its HP or less (players get the mark, never the numbers). */
export const tokBl = (t) => !!t.bl || (t.hpMax > 0 && t.hp > 0 && t.hp * 2 <= t.hpMax);
export const tokDead = (t) => (t.cond || []).includes('dead');
export const KIND = {
  p: { name: 'Party', col: '#3b6fb0', ring: '#e8f5d8' }, // players blue (enemies red); was green
  m: { name: 'Monster', col: '#a8352b', ring: '#ffd9cf' },
  n: { name: 'NPC', col: '#3d6fb0', ring: '#dbe8ff' },
};
export const TOK_COLS = [
  '#3f8f4f',
  '#2f7f8f',
  '#3d6fb0',
  '#6a4fb0',
  '#a04f9a',
  '#a8352b',
  '#c0632a',
  '#b8952a',
  '#7a6a52',
  '#4a4f58',
];
export const CONDS = [
  ['blinded', 'Blinded', 'Bl', '#b8bec6'],
  ['charmed', 'Charmed', 'Ch', '#ff8fd0'],
  ['deafened', 'Deafened', 'De', '#b8bec6'],
  ['exhaustion', 'Exhaustion', 'Ex', '#d9a96c'],
  ['frightened', 'Frightened', 'Fr', '#c9a0ff'],
  ['grappled', 'Grappled', 'Gr', '#e0ad62'],
  ['incapacitated', 'Incapacitated', 'In', '#ef8a6f'],
  ['invisible', 'Invisible', 'Iv', '#b8e0ff'],
  ['paralyzed', 'Paralyzed', 'Pa', '#ffe14d'],
  ['petrified', 'Petrified', 'Pe', '#c2bbb0'],
  ['poisoned', 'Poisoned', 'Po', '#86d86a'],
  ['prone', 'Prone', 'Pr', '#e3cf96'],
  ['restrained', 'Restrained', 'Re', '#e39a66'],
  ['stunned', 'Stunned', 'St', '#ffd36e'],
  ['surprised', 'Surprised', 'Su', '#ffb86e'], // the DM's to give as a fight starts; over at the end of its first turn (dm-play.js onTurn)
  ['unconscious', 'Unconscious', 'Un', '#a0a6b8'],
  ['concentrating', 'Concentrating', 'Co', '#6fc8ff'],
  // markers from actions and spells (rules help: the DM can add or remove any of them)
  ['dodging', 'Dodging', 'Do', '#e6c84a'],
  ['coverhalf', 'In half cover', '½', '#b8c4d0'],
  ['coverthree', 'In three-quarters cover', '¾', '#b8c4d0'],
  ['coverfull', 'In full cover', 'FC', '#b8c4d0'],
  ['raging', 'Raging', 'Ra', '#ff7a4a'],
  ['blessed', 'Blessed', 'Bs', '#ffe9a8'],
  ['marked', 'Hunter’s Mark', 'HM', '#7fe08a'],
  ['hexed', 'Hexed', 'Hx', '#c890ff'],
  ['inspired', 'Inspired', 'Is', '#a0d0ff'],
  ['stopped', 'Speed 0', 'S0', '#ff9a5a'], // Sentinel
  // markers that change rolls, AC or movement; the DM can add or remove any of them
  ['baned', 'Baned', 'Bn', '#9a72b8'],
  ['shielded', 'Shield', 'Sh', '#8fd0ff'],
  ['sfaith', 'Shield of Faith', 'SF', '#ffe9a8'],
  ['marmor', 'Mage Armor', 'MA', '#8fb0ff'],
  ['hasted', 'Hasted', 'Ha', '#ffe14d'],
  ['slowed', 'Slowed', 'Sl', '#6f9cff'],
  ['outlined', 'Faerie Fire', 'FF', '#d08cff'],
  ['helped', 'Helped', 'He', '#7fe08a'],
  ['hidden', 'Hidden', 'Hi', '#9d998c'],
  ['disengaged', 'Disengaged', 'Di', '#e6c84a'],
  ['dashing', 'Dashing', 'Da', '#f0c070'], // a dust trail on each move for the rest of the turn
  ['reckless', 'Reckless', 'Rk', '#ff7a4a'],
  ['turned', 'Turned', 'Tu', '#ffe9a8'],
  ['guided', 'Guidance', 'Gd', '#9fe0c0'],
  ['resisted', 'Resistance', 'Rz', '#c0d0ff'],
  ['heated', 'Heat Metal', 'Ht', '#ff8a4a'],
  ['goaded', 'Goaded', 'Go', '#ff8a70'],
  ['distracted', 'Distracted', 'Ds', '#f3dcab'],
  ['feinting', 'Feinting', 'Fe', '#e6c84a'],
  ['empowered', 'Empowered', 'Em', '#ff9a5a'],
  ['heroic', 'Heroism', 'Hr', '#ffe9a8'],
  ['aided', 'Aid', 'Ai', '#ffe9a8'],
  ['warded', 'Protection from Evil and Good', 'PE', '#ffe9a8'],
  ['sanct', 'Sanctuary', 'Sa', '#ffe9a8'],
  ['bark', 'Barkskin', 'Bk', '#7fe08a'],
  ['dward', 'Death Ward', 'DW', '#ffe9a8'],
  ['bloodied', 'Bloodied', 'Bd', '#ff5a48'],
  ['dmgtaken', 'Damage taken', 'Dt', '#ff9a5a'], // the training dummy's running total
  ['dead', 'Dead', '✕', '#d0d0d0'],
];
export const CONDMAP = Object.fromEntries(CONDS.map((c) => [c[0], c]));
export const SHAPES = [
  ['sphere', 'Sphere'],
  ['cone', 'Cone'],
  ['cube', 'Cube'],
  ['square', 'Square'],
  ['line', 'Line'],
  ['cylinder', 'Cylinder'],
  ['emanation', 'Emanation'],
];
export const SPELLS = [
  ['Fireball', 'sphere', 20, 5, 'fire'],
  ['Burning Hands', 'cone', 15, 5, 'fire'],
  ['Thunderwave', 'cube', 15, 5, 'thunder'],
  ['Lightning Bolt', 'line', 100, 5, 'lightning'],
  ['Cone of Cold', 'cone', 60, 5, 'cold'],
  ['Shatter', 'sphere', 10, 5, 'thunder'],
  ['Spirit Guardians', 'emanation', 15, 5, 'radiant'],
  ['Breath weapon (cone)', 'cone', 15, 5, 'fire'],
  ['Breath weapon (line)', 'line', 30, 5, 'acid'],
  ['Entangle', 'square', 20, 5, 'other', 'entangle'],
  ['Spike Growth', 'sphere', 20, 5, 'other', 'spikes'],
  ['Grease', 'square', 10, 5, 'other', 'grease'],
  ['Web', 'square', 20, 5, 'other', 'web'],
  ['Sleet Storm', 'cylinder', 40, 5, 'cold', 'sleet'],
  ["Evard's Black Tentacles", 'square', 20, 5, 'other', 'tentacles'],
  ['Fog Cloud', 'sphere', 20, 5, 'other', 'fog'],
  ['Stinking Cloud', 'sphere', 20, 5, 'poison', 'stinking'],
  ['Cloudkill', 'sphere', 20, 5, 'poison', 'cloudkill'],
  ['Darkness', 'sphere', 15, 5, 'other', 'darkness'],
  ['Hunger of Hadar', 'sphere', 20, 5, 'cold', 'hunger'],
  ['Silence', 'sphere', 20, 5, 'other', 'silence'],
  ['Wall of Fire', 'line', 60, 5, 'fire', 'wallfire'],
  ['Wall of Fire (ring)', 'ring', 10, 5, 'fire', 'wallfire'],
  ['Wall of Ice', 'line', 50, 5, 'cold', 'wallice'],
  ['Wall of Stone', 'line', 50, 5, 'other', 'wallstone'],
  ['Wall of Thorns', 'line', 60, 5, 'other', 'wallthorns'],
  ['Moonbeam', 'cylinder', 5, 5, 'radiant', 'moonbeam'],
  ['Flaming Sphere', 'square', 5, 5, 'fire', 'flamesphere'],
  ['Spiritual Weapon', 'square', 5, 5, 'force', 'spiritweapon'],
  ['Cloud of Daggers', 'square', 5, 5, 'other', 'daggers'],
];
export const mkEl = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
};
/** The size choice nearest a stamp's scale. */
export const szNear = (sc) => SZ_OPTS.reduce((b, o) => (Math.abs(o[0] - sc) < Math.abs(b - sc) ? o[0] : b), 1);
export function tokInitials(n) {
  n = String(n || '').trim();
  if (!n) return '?';
  const w = n.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/), // "Maus (Jerbeen)" is MJ, not M(
    last = w[w.length - 1];
  if (w.length > 1 && /^\d+$/.test(last)) return (w[0][0] || '').toUpperCase() + last;
  if (w.length > 1) return ((w[0][0] || '') + (w[1][0] || '')).toUpperCase();
  return n.slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}
