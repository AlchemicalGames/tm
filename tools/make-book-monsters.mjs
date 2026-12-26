// The DM's book monsters. Reads the maps repo's monsters/src/*.json (one file per
// book: { book, monsters: [stat blocks in the SRD monsters' shape] }), checks every stat block, and writes:
//   monsters/books.monsters.json        every book monster, keyed "b-<name>" (the DM table, the picker, the bestiary)
//   slots/books-monsters.slots.json     their actions, reactions and legendary actions as slots (like monster.slots.json)
// monsters/hand.slots.json (optional) holds what the reader can't make of the text: { slots: { "<slot id>": { field: value } } },
// each field put over the slot's own (null takes it away). A patch for a slot that doesn't exist is an error.
// Holds no book data: give it the maps repo's folder. Fails (exit 1) on a broken stat block; warns on odd numbers.
// Usage: node tools/make-book-monsters.mjs <maps repo folder> [--quiet] [--check <file.json>]
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fillIcons } from './pick-icons.mjs';
import { SRD_GZ } from '../src/rules/srd/monsters-data.js';
import { monsterSlots } from '../src/rules/monsters.js';
import { monsterSlotId, MONSTER_RULES } from '../src/rules/slots.js';
import { fromRules } from '../src/rules/blocks/convert.js';
import { checkBlocks } from '../src/rules/blocks/index.js';

const dir = process.argv[2];
const quiet = process.argv.includes('--quiet');
// --check <file.json>: check that one source file only and write nothing (several writers can check at once)
const only = process.argv.includes('--check') ? process.argv[process.argv.indexOf('--check') + 1] : '';
const srd = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64')));
const ICONS = new Set(Object.keys(srd.i));
const SRD_NAMES = new Set(Object.values(srd.m).map((m) => m.n.toLowerCase()));

export const XP = { 0: 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
const crNum = (cr) => (String(cr).includes('/') ? 1 / +String(cr).split('/')[1] : +cr);
const pbOf = (cr) => Math.max(2, Math.ceil(crNum(cr) / 4) + 1);
/** The average of "18d8+54" (or "2d6", "1d10 - 1"). */
export function avgHd(hd) {
  const r = /^(\d+)d(\d+)\s*(?:([+-])\s*(\d+))?$/.exec(String(hd).replace(/\s+/g, ''));
  if (!r) return null;
  return Math.floor((+r[1] * (+r[2] + 1)) / 2) + (r[3] ? (r[3] === '-' ? -1 : 1) * +r[4] : 0);
}
// the DMG's monster-statistics HP bands (rough: a warning, never an error)
const HP_BAND = [[0, 1, 6], ['1/8', 7, 35], ['1/4', 36, 49], ['1/2', 50, 70], [1, 71, 85], [2, 86, 100], [3, 101, 115], [4, 116, 130], [5, 131, 145], [6, 146, 160], [7, 161, 175], [8, 176, 190], [9, 191, 205], [10, 206, 220], [11, 221, 235], [12, 236, 250], [13, 251, 265], [14, 266, 280], [15, 281, 295], [16, 296, 310], [17, 311, 325], [18, 326, 340], [19, 341, 355], [20, 356, 400], [21, 401, 445], [22, 446, 490], [23, 491, 535], [24, 536, 580], [25, 581, 625], [26, 626, 670], [27, 671, 715], [28, 716, 760], [29, 761, 805], [30, 806, 850]];
const hpCr = (hp) => crNum((HP_BAND.find(([, , hi]) => hp <= hi) || HP_BAND[HP_BAND.length - 1])[0]);
export const slugKey = (n) => 'b-' + String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

const SIZES = new Set(['T', 'S', 'M', 'L', 'H', 'G']);
const PAIRS = (v) => Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string' && p[0] && p[1]);

/** Problems with one stat block: { errors: [], warnings: [] }. */
export function checkMonster(m) {
  const E = [];
  const W = [];
  if (!m || typeof m !== 'object') return { errors: ['not an object'], warnings: [] };
  for (const k of ['n', 'z', 't', 'a', 'ac', 'hd', 'sp', 'cr', 'ic', 'bk', 'se']) if (typeof m[k] !== 'string' || !m[k].trim()) E.push(`${k} missing`);
  if (!Number.isInteger(m.hp) || m.hp < 1) E.push('hp must be a whole number above 0');
  if (!Array.isArray(m.ab) || m.ab.length !== 6 || !m.ab.every((x) => Number.isInteger(x) && x >= 1 && x <= 30)) E.push('ab must be 6 ability scores');
  if (m.z && !SIZES.has(m.z)) E.push(`size ${m.z}`);
  if (m.ic && !ICONS.has(m.ic)) E.push(`icon ${m.ic} is not one of the SRD silhouettes`);
  if (m.cr !== undefined && XP[m.cr] === undefined) E.push(`cr ${m.cr}`);
  if (!/^\d+/.test(String(m.ac || ''))) E.push('ac must start with a number');
  for (const k of ['tr', 'ac2', 'lg', 'rx']) if (m[k] !== undefined && !PAIRS(m[k])) E.push(`${k} must be [[name, text]…]`);
  if (!Array.isArray(m.ac2) || !m.ac2.length) E.push('ac2 (actions) missing');
  for (const k of ['sv', 'sk', 're', 'im', 'vu', 'ci', 'la']) if (m[k] !== undefined && typeof m[k] !== 'string') E.push(`${k} must be text`);
  if (E.length) return { errors: E, warnings: W };
  const avg = avgHd(m.hd);
  if (avg === null) E.push(`hd ${m.hd}`);
  else if (Math.abs(avg - m.hp) > 1) W.push(`hp ${m.hp} but ${m.hd} averages ${avg}`);
  if (m.xp !== undefined && m.xp !== XP[m.cr] && !(m.cr === '0' && m.xp === 0)) W.push(`xp ${m.xp} for CR ${m.cr} (expected ${XP[m.cr]})`);
  if (m.pb !== undefined && m.pb !== pbOf(m.cr)) W.push(`pb ${m.pb} for CR ${m.cr} (expected ${pbOf(m.cr)})`);
  const c = crNum(m.cr);
  const h = hpCr(m.hp);
  if (c >= 1 && (h > c + 6 || h < c - 6)) W.push(`HP ${m.hp} is far from CR ${m.cr}'s usual range`);
  if (SRD_NAMES.has(m.n.toLowerCase())) W.push('same name as an SRD monster');
  return { errors: E, warnings: W };
}

const monsterAnim = (t) => {
  if (t.area) return /breath|cone/i.test(t.n + ' ' + t.m) ? 'breath' : '';
  if (t.k !== 'atk') return '';
  if (t.ranged) return 'shot';
  if (/bite|jaws|beak/i.test(t.n)) return 'bite';
  if (/claw|talon|rake/i.test(t.n)) return 'claw';
  if (/tail/i.test(t.n)) return 'tail';
  if (/gore|horn|tusk|ram\b/i.test(t.n)) return 'gore';
  return 'melee';
};
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** The slots of one book monster, and its actions that became nothing the table can roll (notes). */
export function slotsOf(m) {
  const T = monsterSlots(m, [], []);
  const out = [];
  for (const list of ['a', 'b', 'r', 'l'])
    for (const t of T[list]) {
      if (!/^[mrl]:/.test(t.id)) continue;
      const anim = monsterAnim(t);
      out.push({
        id: monsterSlotId(m, t), name: t.n, src: m.bk, kind: list === 'l' ? 'legendary' : t.k === 'atk' ? 'attack' : 'monster',
        when: list === 'r' ? 'reaction' : list === 'l' ? 'legendary' : list === 'b' ? 'bonus' : 'action', from: m.n, icon: t.i, for: 'monster',
        rules: pick(t, MONSTER_RULES),
        ...(anim ? { anim: { use: anim } } : {}),
      });
    }
  return out;
}

async function main() {
  if (!dir) {
    console.error('Usage: node tools/make-book-monsters.mjs <maps repo folder> [--quiet]');
    process.exit(1);
  }
  const srcDir = join(dir, 'monsters', 'src');
  const files = (await readdir(srcDir)).filter((f) => f.endsWith('.json') && (!only || f === only.split(/[\\/]/).pop())).sort();
  const hand = await readFile(join(dir, 'monsters', 'hand.slots.json'), 'utf8').then(JSON.parse, () => ({ slots: {} }));
  const patched = new Set();
  const all = {};
  const slots = [];
  let errors = 0;
  let warnings = 0;
  const per = {};
  for (const f of files) {
    const data = JSON.parse(await readFile(join(srcDir, f), 'utf8'));
    const book = data.book;
    for (const raw of data.monsters || []) {
      const m = { ...raw, bk: raw.bk || book };
      if (m.xp === undefined && XP[m.cr] !== undefined) m.xp = XP[m.cr];
      if (m.pb === undefined && m.cr !== undefined) m.pb = pbOf(m.cr);
      const { errors: E, warnings: W } = checkMonster(m);
      const key = slugKey(m.n || '?');
      if (all[key]) E.push(`${m.n} is in the list twice`);
      for (const e of E) console.error(`✖ ${f} ${m.n || '?'}: ${e}`);
      if (!quiet) for (const w of W) console.warn(`! ${f} ${m.n}: ${w}`);
      errors += E.length;
      warnings += W.length;
      if (E.length) continue;
      all[key] = m;
      per[m.bk] = (per[m.bk] || 0) + 1;
      const S = slotsOf(m).map(fromRules).map((s) => {
        const fix = hand.slots[s.id];
        if (!fix) return s;
        patched.add(s.id);
        return Object.fromEntries(Object.entries({ ...s, ...fix }).filter(([, v]) => v !== null));
      });
      for (const s of S) for (const p of checkBlocks(s)) console.error(`✖ ${f} ${m.n}: slot ${s.id}: ${p}`), errors++;
      const attacks = m.ac2.filter(([n, t]) => !/^multiattack/i.test(n) && /Attack:|saving throw/i.test(t));
      for (const [n] of attacks) if (!S.some((s) => s.name === n || s.name.startsWith(n + ':'))) console.error(`✖ ${f} ${m.n}: action ${n} made no slot`), errors++;
      slots.push(...S);
    }
  }
  if (!only) for (const id of Object.keys(hand.slots)) if (!patched.has(id)) console.error(`✖ hand.slots.json: no slot ${id}`), errors++;
  fillIcons(slots);
  const n = Object.keys(all).length;
  console.log(`${n} book monsters (${Object.entries(per).map(([b, c]) => `${b} ${c}`).join(', ')}), ${slots.length} slots, ${errors} errors, ${warnings} warnings`);
  if (errors) process.exit(1);
  if (only) return;
  await mkdir(join(dir, 'slots'), { recursive: true });
  const made = 'tools/make-book-monsters.mjs from monsters/src (mechanics from the DM\'s own books, in our own words)';
  await writeFile(join(dir, 'monsters', 'books.monsters.json'), JSON.stringify({ file: 'books-monsters', made, m: all }, null, 0).replace(/,"b-/g, ',\n"b-') + '\n');
  await writeFile(join(dir, 'slots', 'books-monsters.slots.json'), JSON.stringify({ file: 'books-monsters', made, slots }, null, 0).replace(/\{"id":/g, '\n{"id":') + '\n');
}
if (/make-book-monsters.mjs$/.test(process.argv[1] || '')) await main();
