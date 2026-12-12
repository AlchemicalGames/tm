// This repo is public. Fails if a file looks like it holds a secret or private details:
// access tokens, email addresses, or any word listed in the TM_PRIVATE_WORDS environment
// variable (comma separated; set it on your own computer, never in the repo).
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const SKIP = new Set(['node_modules', 'test-results', 'dist', 'dist-single', '.git', 'package-lock.json',
  // a third-party font used by the picture tests; its built-in licence text names the font's authors
  'DejaVuSans.ttf',
  // PeerJS (MIT, vendored unchanged): its built-in package description lists its contributors
  'peerjs.min.js']);
const CHECKS = [
  ['an access token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/],
  ['an email address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  // TM1.0.2 (item 23): the rules from the DM's own books live only in the private maps repo (rules/*.json)
  ['the private rules data (rules/ in the private maps repo)', /Private: [\w-]+\/tm-maps only|"rules":\s*"5E 2014"/],
  // TM1.14.0: the Battle Master maneuvers and the PHB feats are book mechanics: they live only in the private
  // slots/books-features.slots.json. A table of them (or a slot of one) coming back into this repo fails here
  ['a book maneuver or feat table (books-features belongs in the private maps repo)', /['"](commanders strike|precision attack|trip attack|pushing attack|menacing attack|disarming attack|goading attack|distracting strike|feinting attack|lunging attack|maneuvering attack|sweeping attack|evasive footwork|riposte|parry|rally|great weapon master|sharpshooter|sentinel|polearm master|lucky|war caster|mage slayer|shield master|crossbow expert)['"]\s*:\s*\{|"group"\s*:\s*"Maneuver"|"file"\s*:\s*"books-features"/i],
  // TM1.15.0: the DM's book monsters (monsters/books.monsters.json, slots/books-monsters.slots.json) are private too
  ['a book monster file (books-monsters belongs in the private maps repo)', /"file"\s*:\s*"books-monsters"|"(bk|src)"\s*:\s*"(MM|MotM|VRGtR|LMoP)"/],
];
// TM1.15.0: with the private repo beside this one, no book monster's stat block ("n": "<its name>") may be in here
try {
  const books = JSON.parse(await readFile(join(REPO, '..', 'tm-maps', 'monsters', 'books.monsters.json'), 'utf8'));
  const names = Object.values(books.m || {}).map((m) => m.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (names.length) CHECKS.push(['a book monster\'s stat block', new RegExp(`"n"\\s*:\\s*"(${names.join('|')})"`)]);
} catch {
  // no private repo here (CI): the file markers above still guard
}
for (const word of (process.env.TM_PRIVATE_WORDS || '').split(',').map((entry) => entry.trim()).filter(Boolean)) {
  CHECKS.push([`the private word "${word}"`, new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')]);
}

async function* walk(folder) {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

let problems = 0;
let checked = 0;
// TM1.0.2: a rules/ folder of book data must never be in the app repo or its build
for (const where of ['rules', 'dist/rules', 'src/rules/books']) {
  try {
    await readdir(join(REPO, where));
    if (where !== 'rules' || (await readdir(join(REPO, where))).some((f) => /\.json$/.test(f))) {
      problems++;
      console.error(`${where}/ looks like the private rules data: it belongs in the private maps repo only`);
    }
  } catch {
    // not there: good
  }
}
// TM1.0.7: the public slot files hold SRD slots only (books.slots.json lives in the private maps repo)
for (const name of (await readdir(join(REPO, 'src/rules/slots')).catch(() => [])).filter((f) => /\.json$/.test(f))) {
  if (!/^(main|monster|items|bestiary|actions|weapons|lab|armoury)\./.test(name)) { // TM1.12.0: actions, weapons, the Lab tests
    problems++;
    console.error(`src/rules/slots/${name}: only the public SRD slot files belong here`);
    continue;
  }
  const data = JSON.parse(await readFile(join(REPO, 'src/rules/slots', name), 'utf8'));
  for (const t of [...(data.slots || []), ...(data.entries || [])]) // TM1.20.0: the Armoury's SRD entries too
    if (t.src !== 'SRD' && !(name.startsWith('lab.') && t.src === 'Lab')) { // the Lab's made-up test slots
      problems++;
      console.error(`src/rules/slots/${name}: slot ${t.id} is from ${t.src || 'an unknown source'}, not the SRD`);
    }
}
// TM1.16.0: maps/public/ holds the public maps (read only, for everyone) and nothing else under maps/: each must be a
// plain map file, with no tokens, party, pictures or notes (the DM's own maps stay in the private maps repo)
for (const name of await readdir(join(REPO, 'maps')).catch(() => [])) {
  if (name !== 'public') {
    problems++;
    console.error(`maps/${name}: only maps/public/ belongs in this repo (your own maps stay in the private repo)`);
  }
}
for (const name of await readdir(join(REPO, 'maps', 'public')).catch(() => [])) {
  const where = `maps/public/${name}`;
  // TM1.23.0 (B): the public maps' previews: only <public map>.webp pictures
  if (name === 'previews') {
    for (const pic of await readdir(join(REPO, where))) {
      if (!/^[a-z0-9-]+\.webp$/.test(pic) || !existsSync(join(REPO, 'maps', 'public', pic.replace(/\.webp$/, '.json')))) {
        problems++;
        console.error(`${where}/${pic}: not the preview of a public map`);
      }
    }
    continue;
  }
  let data = null;
  try {
    data = /\.json$/.test(name) ? JSON.parse(await readFile(join(REPO, where), 'utf8')) : null;
  } catch {
    // reported below
  }
  if (name === 'index.json' ? !Array.isArray(data) : !data || !Array.isArray(data.objects)) {
    problems++;
    console.error(`${where}: not a public map file`);
    continue;
  }
  if (name === 'index.json') continue;
  const text = JSON.stringify(data);
  if (data.tokens || data.party || data.notes || /data:image/.test(text)) {
    problems++;
    console.error(`${where}: a public map must not carry tokens, a party, pictures or notes`);
  }
}
for await (const path of walk(REPO)) {
  const text = await readFile(path, 'utf8');
  checked++;
  text.split('\n').forEach((line, index) => {
    for (const [what, pattern] of CHECKS) {
      if (pattern.test(line)) {
        problems++;
        console.error(`${relative(REPO, path)}:${index + 1} looks like it contains ${what}`);
      }
    }
  });
}
console.log(`check-public: ${checked} files checked, ${problems} problem${problems === 1 ? '' : 's'}`);
if (problems) process.exitCode = 1;
