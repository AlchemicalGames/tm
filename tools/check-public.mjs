// This repo is public. Fails if a file looks like it holds a secret or private details:
// access tokens, email addresses, or any word listed in the TM_PRIVATE_WORDS environment
// variable (comma separated; set it on your own computer, never in the repo).
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const SKIP = new Set(['node_modules', 'dist', 'dist-single', '.git', 'package-lock.json',
  // a third-party font used by the picture tests; its built-in licence text names the font's authors
  'DejaVuSans.ttf',
  // PeerJS (MIT, vendored unchanged): its built-in package description lists its contributors
  'peerjs.min.js']);
const CHECKS = [
  ['an access token', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/],
  ['an email address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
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
