// What a character's sheet names, and where: the headings, picks and lists in its Features and Actions text, never a
// word inside a sentence ("you can parry" isn't the maneuver Parry). A feature is the character's when it is one of
// these names and stands under the right kind of heading (a halfling's Lucky trait isn't the Lucky feat). Pure.
import { norm } from './features.js';

const SECTION = (h) => (/features/.test(h) ? 'class' : /species|race|racial|traits$/.test(h) ? 'species' : /^feats?$/.test(h) ? 'feat' : 'other');
const memo = new Map();

/** A line's names: all of it, each side of its colon ("Fighting Style: Dueling"), and the items of a list. */
function namesIn(line) {
  const said = line.replace(/^[*|•-]+\s*/, '').split('•')[0].trim();
  if (!said || said.length > 200) return [];
  const [head, ...rest] = said.split(/:\s+|\s+[-–—]\s+/);
  const out = [said, head, rest.join(' ')];
  // a list ("Metamagic: Quickened Spell, Twinned Spell"), not a sentence with commas
  for (const text of [said, rest.join(' ')]) {
    const items = text.split(/\s*[,;/]\s*/);
    if (items.length > 1 && !/[.!?]$/.test(text) && items.every((x) => /^[A-Z]/.test(x) && x.split(' ').length < 7)) out.push(...items);
  }
  return out.filter((n) => /^[A-Z0-9]/.test(n)).map(norm).filter(Boolean);
}

/** @returns {Map<string, Set<string>>} each name on the sheet → the kinds of heading it is under */
export function sheetNames(c) {
  const key = `${(c && c.feats) || ''}\u0000${(c && c.acts) || ''}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = new Map();
  const add = (n, sec) => (out.get(n) || out.set(n, new Set()).get(n)).add(sec);
  let sec = 'other';
  for (const raw of String((c && c.feats) || '').split('\n')) {
    const h = /^===\s*(.+?)\s*===$/.exec(raw.trim());
    if (h) sec = SECTION(h[1].toLowerCase());
    else for (const n of namesIn(raw.trim())) add(n, sec);
  }
  // the Actions box repeats what the features say, under no heading of theirs; its list of what anyone can do names nothing
  let anyone = false;
  for (const raw of String((c && c.acts) || '').split('\n')) {
    const line = raw.trim();
    if (!line || /^===/.test(line)) continue;
    if (anyone || /^standard actions$/i.test(line)) anyone = !anyone;
    else for (const n of namesIn(line)) if (!out.has(n)) add(n, 'box');
  }
  if (memo.size > 24) memo.clear();
  memo.set(key, out);
  return out;
}

/** Is one of these names on the sheet, under none but the headings in `not`? */
export function onSheet(c, names, not = []) {
  const N = sheetNames(c);
  return names.some((n) => { const secs = N.get(norm(n)); return !!secs && [...secs].some((s) => !not.includes(s)); });
}
