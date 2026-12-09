// TM1.12.0: makes src/rules/slots/weapons.slots.json from the SRD 5.1 equipment table in the rules library (CC BY 4.0):
// every SRD weapon as a slot with its attack block (ability, dice, type, properties, range, reach, ammunition) and
// its choices (versatile two hands, throwing a melee weapon). Run once; the file is then edited by hand or in the Lab.
// Usage: node tools/make-weapons.mjs
import { writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { LIBRARY_GZ } from '../src/rules/srd/library-data.js';
import { slug } from '../src/rules/slot-apply.js';
import RECIPES from '../src/engine/anim/recipes.js';

const raw = JSON.parse(gunzipSync(Buffer.from(LIBRARY_GZ, 'base64')));
const AMMO = { shortbow: 'arrows', longbow: 'arrows', 'crossbow, light': 'bolts', 'crossbow, hand': 'bolts', 'crossbow, heavy': 'bolts', blowgun: 'needles', sling: 'bullets' };
const ICON = [[/bow$|^crossbow/i, 'bow'], [/dagger|dart/i, 'dagger'], [/axe/i, 'axe'], [/hammer|maul|club|mace|morningstar|flail|pick/i, 'hammer'], [/spear|javelin|pike|trident|lance|glaive|halberd/i, 'spear'], [/staff/i, 'staff'], [/sling|blowgun/i, 'sling'], [/whip/i, 'whip'], [/net/i, 'web']];
const ANIM = [[/crossbow/i, 'crossbow'], [/bow$/i, 'bow'], [/sling|blowgun/i, 'sling'], [/dart/i, 'dart'], [/javelin/i, 'javelin'], [/dagger/i, 'dagger'], [/axe/i, 'axe'], [/hammer|maul|club|mace|morningstar|flail/i, 'smash'], [/whip/i, 'lash'], [/net/i, 'fling'], [/spear|pike|trident|lance|rapier|glaive|halberd/i, 'stab']];
const pick = (L, n, d) => (L.find(([re]) => re.test(n)) || [0, d])[1];

const slots = [];
for (const [name, , text] of raw.items.filter((i) => i[1] === 'Weapon')) {
  const t = String(text);
  const kindOf = /Ranged weapon/i.test(t) ? 'ranged' : 'melee';
  const cls = /^(Simple|Martial)/i.exec(t)[1].toLowerCase();
  const dm = /Damage:\s*(\d*d?\d+)\s+(\w+)/i.exec(t);
  const two = /Two-handed:\s*(\d*d\d+)/i.exec(t);
  const rg = /Range:\s*(\d+)\/(\d+)/i.exec(t);
  const props = ((/Properties:\s*([^·]+)/i.exec(t) || [])[1] || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const has = (p) => props.includes(p);
  const reach = has('reach') ? 10 : 5;
  const flat = dm && /^\d+$/.test(dm[1]) ? +dm[1] : 0; // the blowgun's "1 piercing"
  const atk = {
    b: 'attack', kind: kindOf, ab: has('finesse') ? 'finesse' : kindOf === 'ranged' ? 'dex' : 'str',
    ...(dm && !flat ? { dice: dm[1] } : {}), ...(flat ? { bonus: flat } : {}), ...(dm ? { type: dm[2].toLowerCase() } : {}),
    ...(props.length ? { props: props.join(', ') } : {}),
    ...(rg ? { rng: +rg[1], lng: +rg[2] } : {}), ...(has('thrown') && !rg ? { rng: 20, lng: 60 } : {}), ...(reach > 5 ? { reach } : {}),
    ...(AMMO[name.toLowerCase()] ? { ammo: AMMO[name.toLowerCase()] } : {}),
  };
  if (has('thrown') && /javelin/i.test(name)) Object.assign(atk, { rng: 30, lng: 120 });
  if (has('thrown') && /^trident|^spear|^dagger|^handaxe|^light hammer/i.test(name) && !rg) Object.assign(atk, { rng: 20, lng: 60 });
  const always = [];
  if (two) always.push({ b: 'toggle', label: 'Two hands', dice: two[1] });
  if (has('thrown') && kindOf === 'melee') always.push({ b: 'toggle', label: 'Throw', thrown: true });
  if (/^net$/i.test(name)) always.push({ b: 'note', say: 'A Large or smaller creature hit is restrained until freed: DC 10 Strength check, or 5 slashing damage to the net (AC 10). Huge and formless creatures aren’t affected.' });
  if (/^lance$/i.test(name)) always.push({ b: 'note', say: 'Disadvantage against a target within 5 ft; needs two hands when not mounted.' });
  const anim = pick(ANIM, name, kindOf === 'ranged' ? 'bow' : 'melee');
  if (!RECIPES[anim]) throw Error('no recipe ' + anim);
  const say = [`${cls[0].toUpperCase() + cls.slice(1)} ${kindOf} weapon`, dm ? `${dm[1]} ${dm[2].toLowerCase()}` : 'no damage', two ? `two hands ${two[1]}` : '', rg ? `range ${rg[1]}/${rg[2]} ft` : '', props.length ? props.join(', ') : ''].filter(Boolean).join(' · ');
  slots.push({
    id: 'weapon.' + slug(name), name, src: 'SRD', kind: 'attack', when: 'action', icon: pick(ICON, name, kindOf === 'ranged' ? 'bow' : 'sword'), does: say, for: 'weapon', cat: `${cls} ${kindOf}`,
    aim: 'foe', range: { ft: rg ? +rg[1] : reach, ...(rg ? { long: +rg[2] } : atk.lng ? { long: atk.lng } : {}) },
    hit: /^net$/i.test(name) ? [atk, { b: 'condition', cond: 'restrained', escape: 10 }] : [atk], ...(always.length ? { always } : {}), anim: { use: anim },
  });
}
const out = `{"file":"weapons","made":"tools/make-weapons.mjs from SRD 5.1 (CC BY 4.0)","slots":[\n${slots.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`;
await writeFile(new URL('../src/rules/slots/weapons.slots.json', import.meta.url), out);
console.log(`${slots.length} weapons`);
