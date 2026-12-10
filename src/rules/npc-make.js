// TM1.17.0: the DM's quick NPC maker: a name, an SRD race, an SRD class (or a commoner) and a level make a character
// sheet in the same shape a D&D Beyond PDF gives (character.js), so an NPC plays at the table like a player's
// character: its class features (named as the class slot files name them), weapons, spells and slots. Not a real
// build: the standard array, starting armour and weapons, a sensible SRD spell list. Pure; the DM can change anything.
// Also the sheet maker the Lab's sample party uses (apps/table/lab-party.js).
import { NPC_RACES, NPC_CLASSES, NPC_PROFS, NPC_SAVE, FULL, W, AMMO, ARMOUR } from './npc-data.js';

export { NPC_RACES, NPC_CLASSES };

const SK = ['acrobatics', 'animal', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight', 'stealth', 'survival'];
const SK_AB = { acrobatics: 'dex', animal: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', sleight: 'dex', stealth: 'dex', survival: 'wis' };
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const mod = (n) => Math.floor((n - 10) / 2);
/** A spell row as a sheet lists it. */
export const spell = (n, lvl, save = '') => ({ n, lvl, src: '', save, time: '', range: '', comp: '', dur: '', notes: '' });

/** A character sheet from its numbers: saves, skills, passives and initiative worked out. */
export function sheet({ lvl = 5, nm, cls, ab, svp, skp, ske = [], hp, ac, speed = 30, hdie, atk, sc = null, spells = [], slots = {}, feats, acts = '', gear = [], pc, race = 'Human', src = 'lab', senses = '', def = '', profs = '' }) {
  const prof = 2 + Math.floor((lvl - 1) / 4);
  const sv = Object.fromEntries(Object.entries(ab).map(([k, v]) => [k, mod(v) + (svp.includes(k) ? prof : 0)]));
  const sk = Object.fromEntries(SK.map((k) => [k, mod(ab[SK_AB[k]]) + (ske.includes(k) ? 2 * prof : skp.includes(k) ? prof : 0)]));
  return { v: 1, id: '', nm, cls, lvl, race, bg: '', align: '', ab, sv, svp, sk, skp, ske, prof, ac, hp, speed, spd: `${speed} ft. (Walking)`, init: mod(ab.dex), hdie, hdn: lvl,
    pas: { per: 10 + sk.perception, ins: 10 + sk.insight, inv: 10 + sk.investigation }, senses, def, profs, atk, sc, spells, slots, pact: null, feats, acts, gear, src, pc, pd: '', at: 0 };
}

const raceOf = (r) => NPC_RACES.find((x) => x.k === r || x.n === r || x.n.toLowerCase() === String(r || '').toLowerCase()) || NPC_RACES.find((x) => x.k === 'human');
const classOf = (k) => {
  const key = String(k || '').toLowerCase();
  return NPC_CLASSES[key] ? key : Object.keys(NPC_CLASSES).find((x) => NPC_CLASSES[x].n.toLowerCase() === key) || 'commoner';
};
const plus = (n) => (n > 0 ? `+${n}` : n < 0 ? `-${-n}` : '');

/** The ability scores: the class's standard array, the race's bonuses, then each improvement (2 points) to the first
 *  ability in the class's order still under 20; a barbarian's Primal Champion at 20. */
function scores(C, R, L) {
  const ab = Object.fromEntries(AB.map((a, i) => [a, C.ab[i]]));
  for (const [a, n] of Object.entries(R.ab)) ab[a] += n;
  if (R.any) for (const a of AB.filter((x) => !R.ab[x]).sort((x, y) => ab[y] - ab[x] || AB.indexOf(x) - AB.indexOf(y)).slice(0, R.any)) ab[a] += 1;
  const asis = C.feats.filter((f) => f.name === 'Ability Score Improvement' && f.lvl <= L).length;
  for (let p = 0; p < 2 * asis; p++) {
    const a = C.asi.find((x) => ab[x] < 20);
    if (a) ab[a]++;
  }
  if (C.n === 'Barbarian' && L >= 20) for (const a of ['str', 'con']) ab[a] = Math.min(24, ab[a] + 4);
  return ab;
}

/** The class's spells for level L: cantrips, then at least one spell of each level it can cast, then more, low levels
 *  first, up to the number it knows or prepares. Warlocks add one Mystic Arcanum spell per level 6–9. */
function spellsOf(C, L, ab, top, prof) {
  if (!C.cast || !top) return [];
  const dc = 8 + prof + mod(ab[C.cast]);
  const row = (n, lv) => spell(n, lv, NPC_SAVE[n] ? `${NPC_SAVE[n].toUpperCase()} ${dc}` : '');
  const out = [];
  if (C.cantrips) out.push(...C.spells[0].slice(0, C.cantrips[L >= 10 ? 2 : L >= 4 ? 1 : 0]).map((n) => row(n, 0)));
  const want = C.known ? C.known[L - 1] : Math.max(1, mod(ab[C.cast]) + (C.kind === 'half' ? Math.floor(L / 2) : L));
  const pick = [];
  for (let lv = top; lv >= 1; lv--) if (C.spells[lv] && C.spells[lv][0]) pick.push([lv, 0]);
  for (let i = 1, more = true; more && pick.length < want; i++) {
    more = false;
    for (let lv = 1; lv <= top && pick.length < want; lv++) if (C.spells[lv] && C.spells[lv][i]) {
      pick.push([lv, i]);
      more = true;
    }
  }
  pick.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  out.push(...pick.map(([lv, i]) => row(C.spells[lv][i], lv)));
  if (C.kind === 'pact') for (const [lv, at] of [[6, 11], [7, 13], [8, 15], [9, 17]]) if (L >= at) out.push(row(C.spells[lv][0], lv));
  return out;
}

/** The Features & Traits text, as a D&D Beyond sheet prints it (class features to level L, then the racial traits). */
function featsOf(C, R, L, fill) {
  const own = C.feats.filter((f) => f.lvl <= L);
  const lines = own.length ? [`=== ${C.n.toUpperCase()} FEATURES ===`, ...own.map((f) => `* ${f.name} • SRD${f.pick ? `\n\n   | ${f.pick}` : ''}`)] : [];
  lines.push('=== RACIAL TRAITS ===', ...R.traits.map(([n, t, use]) => `* ${n} • SRD\n${t.replace(/\{(\w+)\}/g, (_, k) => fill[k])}${use ? `\n\n   | ${use}` : ''}`));
  return lines.join('\n\n');
}

/** An NPC's sheet: `race` a key or name from NPC_RACES, `cls` a key or name from NPC_CLASSES ('commoner' too), `level` 1–20. */
export function npcSheet({ name = 'NPC', race = 'human', cls = 'commoner', level = 1 } = {}) {
  const R = raceOf(race);
  const k = classOf(cls);
  const C = NPC_CLASSES[k];
  const L = Math.max(1, Math.min(20, Math.round(+level) || 1));
  const prof = 2 + Math.floor((L - 1) / 4);
  const ab = scores(C, R, L);
  const m = (a) => mod(ab[a]);
  const has = (n) => C.feats.some((f) => f.lvl <= L && (f.name === n || f.pick === n));

  // skills: the race's, then the class's picks (and a College of Lore bard's three more), expertise in the first ones
  const skp = [];
  const take = (list, n) => {
    for (const s of list) if (n > 0 && !skp.includes(s)) {
      skp.push(s);
      n--;
    }
  };
  if (Array.isArray(R.skills)) take(R.skills, R.skills.length);
  const classSk = [];
  for (const s of C.sk) if (classSk.length < C.nsk && !skp.includes(s)) classSk.push(s);
  take(classSk, classSk.length);
  if (has('Bonus Proficiencies')) take(C.sk, 3);
  if (R.skills === 2) take(['insight', 'persuasion', 'perception', 'deception', 'history', 'athletics', 'stealth'], 2);
  const ske = classSk.slice(0, (C.exp || []).filter(([lv]) => L >= lv).reduce((n, [, x]) => n + x, 0));

  // armour class
  const A = C.arm;
  const style = (n) => C.feats.some((f) => f.lvl <= L && f.pick === n);
  let ac = 10 + m('dex');
  if (A.armour) {
    const [base, cap] = ARMOUR[A.armour];
    ac = base + (cap === null ? m('dex') : Math.min(cap, m('dex'))) + (style('Defense') ? 1 : 0);
  } else if (A.un) ac = 10 + m('dex') + m(A.un);
  else if (A.draconic) ac = 13 + m('dex');
  if (A.shield) ac += 2;

  // attacks: Finesse uses the better of Str and Dex, ranged weapons Dex, a monk's weapons Dex if it's better
  const atk = C.w.map(([n]) => {
    const [d, t, notes, a0] = W[n];
    const ranged = /Range/.test(notes) && !/Thrown/.test(notes);
    const a = /Finesse/.test(notes) || (C.n === 'Monk' && !/Heavy|Two-Handed/.test(notes)) ? (m('dex') > m('str') ? 'dex' : 'str') : ranged ? 'dex' : a0;
    const hit = m(a) + prof + (ranged && style('Archery') ? 2 : 0);
    const dmg = m(a) + (!/Range|Two-Handed/.test(notes) && style('Dueling') ? 2 : 0);
    return { n, hit, dmg: `${d}${plus(dmg)} ${t}`, notes };
  });

  // spellcasting
  let slots = {};
  let pact = null;
  if (C.kind === 'full') slots = Object.fromEntries(FULL[L].map((n, i) => [i + 1, n]));
  if (C.kind === 'half' && L >= 2) slots = Object.fromEntries(FULL[Math.ceil(L / 2)].map((n, i) => [i + 1, n]));
  if (C.kind === 'pact') pact = { lvl: Math.min(5, Math.ceil(L / 2)), n: L >= 17 ? 4 : L >= 11 ? 3 : L >= 2 ? 2 : 1 };
  const top = pact ? pact.lvl : Object.keys(slots).length;
  const casts = C.cast && top > 0;
  const sc = casts ? { ab: C.cast.toUpperCase(), dc: 8 + prof + mod(ab[C.cast]), atk: prof + mod(ab[C.cast]), cls: C.n } : null;
  const spells = spellsOf(C, L, ab, top, prof);

  // hit points: the die's most at level 1, its average after; Constitution each level; a hill dwarf's and a draconic
  // sorcerer's extra 1 a level
  const per = (C.commoner ? 4.5 : C.hd / 2 + 1) + m('con');
  const first = (C.commoner ? 4 : C.hd) + m('con');
  const hp = Math.max(L, Math.floor(first + (L - 1) * Math.max(1, per)) + L * ((R.hpLvl || 0) + (A.draconic ? 1 : 0)));

  let speed = R.speed;
  if (has('Fast Movement')) speed += 10;
  if (has('Unarmored Movement')) speed += [[18, 30], [14, 25], [10, 20], [6, 15], [2, 10]].find(([lv]) => L >= lv)[1];

  const breath = `${L >= 16 ? 5 : L >= 11 ? 4 : L >= 6 ? 3 : 2}d6`;
  const feats = featsOf(C, R, L, { breath, bdc: 8 + m('con') + prof });
  const gear = [];
  if (A.armour) gear.push({ n: A.armour, q: 1 });
  if (A.shield) gear.push({ n: 'Shield', q: 1 });
  for (const [n, q] of C.w) {
    gear.push({ n, q });
    if (AMMO[n] && !gear.some((g) => g.n === AMMO[n][0])) gear.push({ n: AMMO[n][0], q: AMMO[n][1] });
  }
  gear.push({ n: 'Potion of Healing', q: 1 }, { n: 'Torch', q: 1 });
  const [armour, weapons, tools] = NPC_PROFS[k];
  const profs = [['ARMOR', armour], ['WEAPONS', [weapons, R.weapons].filter(Boolean).join(', ')], ['TOOLS', tools], ['LANGUAGES', R.lang]]
    .filter(([, v]) => v).map(([h, v]) => `=== ${h} ===\n${v}`).join('\n\n');

  const c = sheet({ lvl: L, nm: String(name || 'NPC').slice(0, 40), cls: `${C.n} ${L}`, ab, svp: C.sv, skp, ske, hp, ac, speed, hdie: C.hd, atk, sc, spells, slots, feats, gear, pc: '',
    race: R.n, src: 'npc', senses: R.dv ? `Darkvision ${R.dv} ft.` : '', def: R.def || '', profs });
  c.pact = pact;
  c.size = R.size;
  return c;
}
