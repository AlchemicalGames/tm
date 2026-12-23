// The rules library's packed data (TM0.9), fetched and unpacked once, when first needed. Each part is its own download:
// the spells (the library and a character sheet's "Show all"), and the rules, equipment and magic items.
// System Reference Document 5.1 by Wizards of the Coast LLC, CC BY 4.0.

import { unpack } from './unpack.js';
import ACTIONS from '../slots/actions.slots.json' with { type: 'json' };
import { classesOf } from '../character.js';

const mainSlots = () => import('../slots/main.slots.json', { with: { type: 'json' } }).then((m) => m.default);
let spells = null;
/**
 * Every SRD spell as { n, lvl, school, time, range, comp, dur, conc, ritual, cls: ['wizard'…], text, higher, save, atk }:
 * its slot says what it is, the packed file adds its words.
 */
export function loadSpells() {
  spells ||= Promise.all([import('./spells-data.js').then(({ SPELLS_GZ }) => unpack(SPELLS_GZ)), mainSlots()]).then(([words, { slots: list }]) => {
    const byId = new Map(list.map((s) => [s.id, s]));
    return words.map(([id, text, higher, save, atk]) => {
      const s = byId.get(id);
      return { n: s.name, lvl: s.level, school: s.school, time: s.cast, range: s.range.say, comp: s.components, dur: s.dur, conc: s.conc ? 1 : 0, ritual: s.ritual ? 1 : 0, cls: s.classes, text, higher, save, atk };
    });
  });
  return spells;
}

// the slot files (src/rules/slots), each its own download: the main slots (spells, standard actions) with the
// spells, the monster slots on the DM table only
let slots = null;
/** The slot set (rules/slots.js slotSet), with the monsters' slots when `dm`. */
export const loadSlots = (dm) =>
  (slots ||= Promise.all([import('../slots.js'), mainSlots(), dm ? import('../slots/monster.slots.json') : null, import('../slots/weapons.slots.json'), import('../slots/items.slots.json')]).then(([T, main, mon, weapons, items]) => {
    const set = T.slotSet(ACTIONS, main, mon && mon.default, weapons.default, items.default); // the actions are in the first download
    if (books) set.add(books);
    if (bookFeats) set.add(bookFeats);
    if (bookMons) set.add(bookMons);
    for (const f of classFiles) set.add(f);
    if (armoury) addArmoury(set, armoury);
    return set;
  }));
// a character with no spells needs only the weapon and item slots (not the spells' big file): the actions,
// weapons and items, the whole set once it loads
let gear = null;
export const loadGear = () =>
  slots || (gear ||= Promise.all([import('../slots.js'), import('../slots/weapons.slots.json'), import('../slots/items.slots.json')]).then(([T, weapons, items]) => {
    const set = T.slotSet(ACTIONS, weapons.default, items.default);
    if (books) set.add(books);
    for (const f of classFiles) set.add(f);
    if (armoury) addArmoury(set, armoury);
    return set;
  }));

// the Armoury's entries (rules/armoury.js) as slots over the rest, and its armour and shields for the AC.
// The DM table gives every entry (the SRD's, the books' and the DM's own); a player's page only the entries for the
// items on their own character (the sheet message's `ar`).
let armoury = null;
let armourySet = null;
function addArmoury(set, entries) {
  armourySet = Promise.all([import('../armoury.js'), import('../gear.js')]).then(([A, G]) => {
    set.add(A.armourySlots(entries, set));
    G.setArmouryGear(A.gearTable(entries));
    return set;
  });
  return armourySet;
}
/** When the Armoury entries being added are in the slot set (null: none are). */
export const armouryIn = () => armourySet;
/** Use these Armoury entries: a promise once the slot set has them (or null while no set is loaded yet). */
export function setArmoury(entries) {
  armoury = Array.isArray(entries) ? entries : [];
  const s = slots || gear;
  return s ? s.then((set) => addArmoury(set, armoury)) : null;
}
/** The SRD's Armoury (gear and magic items with prices): its own download, on the DM side only. */
export const loadSrdArmoury = () => import('../slots/armoury.srd.json').then((m) => m.default.entries);
// the class features (slots/classes/*.slots.json), one file per class, each loaded only when a character of
// that class needs it (a player downloads only their own class's), with their reader (rules/class-read.js)
const CLASS_FILES = {
  barbarian: () => import('../slots/classes/barbarian.slots.json'), bard: () => import('../slots/classes/bard.slots.json'),
  cleric: () => import('../slots/classes/cleric.slots.json'), druid: () => import('../slots/classes/druid.slots.json'),
  fighter: () => import('../slots/classes/fighter.slots.json'), monk: () => import('../slots/classes/monk.slots.json'),
  paladin: () => import('../slots/classes/paladin.slots.json'), ranger: () => import('../slots/classes/ranger.slots.json'),
  rogue: () => import('../slots/classes/rogue.slots.json'), sorcerer: () => import('../slots/classes/sorcerer.slots.json'),
  warlock: () => import('../slots/classes/warlock.slots.json'), wizard: () => import('../slots/classes/wizard.slots.json'),
};
const asked = new Set();
const classFiles = [];
/** Load the class files this character needs and haven't been asked for: a promise once they're in use, or null. */
export function needClasses(c) {
  const keys = classesOf(c && c.cls, c && c.lvl).map((x) => x.k).filter((k) => CLASS_FILES[k] && !asked.has(k));
  if (!keys.length) return null;
  for (const k of keys) asked.add(k);
  return Promise.all([import('../class-read.js'), ...keys.map((k) => CLASS_FILES[k]())]).then(([R, ...got]) => {
    const files = got.map((f) => f.default);
    R.useClasses(files);
    classFiles.push(...files);
    for (const f of files) {
      if (slots) slots.then((set) => set.add(f)).catch(() => {});
      else if (gear) gear.then((set) => set.add(f)).catch(() => {});
    }
  }).catch(() => { for (const k of keys) asked.delete(k); });
}
/** Every class file (the Lab). */
export const loadAllClasses = () => needClasses({ cls: Object.keys(CLASS_FILES).map((k) => k + ' 20').join(' / ') }) || Promise.resolve();

// the DM's book features (his library's slots/books-features.slots.json on the DM table; on a player's page,
// the rows of their own features the DM table sends with their sheet): they act through the class reader when a sheet
// names them. Never part of the app.
let bookFeats = null;
let bookKey = '';
/** Use these book feature slots: a promise once the class reader has them (or null when nothing changed). */
export function setBookFeatures(file) {
  const list = file && Array.isArray(file.slots) ? file.slots : [];
  const key = list.map((s) => s.id).join(',');
  if (!list.length || key === bookKey) return null;
  bookKey = key;
  bookFeats = { file: 'books-features', slots: list };
  if (slots) slots.then((set) => set.add(bookFeats)).catch(() => {});
  return import('../class-read.js').then((R) => R.useBooks(list));
}
// the DM's book monsters' actions (his library's slots/books-monsters.slots.json), on the DM table only
let bookMons = null;
export function setBookMonsterSlots(file) {
  if (!file || !Array.isArray(file.slots)) return;
  bookMons = file;
  if (slots) slots.then((set) => set.add(file)).catch(() => {});
}
// the DM's book slots (his maps repo's slots/books.slots.json: new slots and his edits of SRD ones) go over
// the public ones, now or as soon as the set loads
let books = null;
export function setBookSlots(file) {
  books = file;
  if (file && slots) slots.then((set) => set.add(file)).catch(() => {});
}

let library = null;
/** { rules: [{ n, md, parts: [{ n, md, depth }] }], items: [{ n, cat, text }], magic: [{ n, rarity, text }] }. */
export function loadLibrary() {
  library ||= import('./library-data.js').then(async ({ LIBRARY_GZ }) => {
    const raw = await unpack(LIBRARY_GZ);
    return {
      rules: raw.rules.map(([n, md]) => ({ n, md, parts: splitSections(md) })),
      items: raw.items.map(([n, cat, text]) => ({ n, cat, text })),
      magic: raw.magic.map(([n, rarity, text]) => ({ n, rarity, text })),
    };
  });
  return library;
}

/** A rules section's sub-headings, each with its own text (so a search can land on "Opportunity Attacks"). */
export function splitSections(md) {
  const parts = [];
  let cur = null;
  for (const line of String(md).split('\n')) {
    const h = /^(#{3,5})\s+(.*)$/.exec(line);
    if (h) {
      cur = { n: h[2].trim(), depth: h[1].length, md: line + '\n' };
      parts.push(cur);
    } else if (cur) cur.md += line + '\n';
  }
  // a heading's part runs on through deeper headings under it
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length && parts[j].depth > parts[i].depth; j++) parts[i].md += parts[j].md;
  return parts.map((p) => ({ ...p, md: p.md.trim() }));
}
