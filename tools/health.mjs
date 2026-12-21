// The health check: the refactoring rules a machine can check, as hard failures (npm run health; CI runs it with lint).
//
//   node tools/health.mjs              check, then print the counts STATUS.md quotes
//   node tools/health.mjs --baseline   rewrite tools/health-baseline.json from the code as it is now
//
// What was already wrong when a rule came in is listed in tools/health-baseline.json. The lists only shrink: something
// new fails, and so does an entry that is no longer needed (take it off the list). Rewrite the baseline only after
// removing things from it, never to let something new through.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const BASELINE = join(REPO, 'tools', 'health-baseline.json');

export const MAX_LINES = 1000; // lines of code; blank lines and comments don't count
const ART = /^src\/(stamps|terrain)\/art\//; // drawing code: long on purpose
const BLUR_PAGES = /^src\/(apps\/(start|armoury|bestiary|rules)\/|ui\/page-look\.js$)/;

// One home for each shared helper: what a copy looks like, and the files that may hold it.
const HELPERS = [
  { what: 'an HTML escape', use: 'esc from src/ui/html.js', find: /['"]&lt;['"]/, homes: ['src/ui/html.js'] },
  { what: 'an ability modifier sum', use: 'mod from src/rules/character.js (src/core/ability.js in ui/)', find: /-\s*10\)\s*(\/\s*2|>>\s*1)/, homes: ['src/core/ability.js'] },
  { what: 'a die roll', use: 'rollDie from src/core/random.js, or src/rules/dice.js', find: /\b1\s*\+\s*Math\.floor\(\s*(Math\.)?(random|rnd|rng)\(\)\s*\*/, homes: ['src/core/random.js'] },
  // the two art copies (v63's and the animation lab's) draw from their own number streams: changing them changes the pictures
  { what: 'a seeded random generator', use: 'seededRandom from src/core/random.js', find: /0x6d2b79f5/i, homes: ['src/core/random.js', 'src/terrain/art/texture-kit.js', 'src/engine/anim/core.js'] },
];

// Combat features are found in a sheet's or stat block's text only by rules/combat/ (characterHas, monsterHas): what a
// regular expression looking for one anywhere else looks like.
const FEATURE_TEXT = /(?<![\w)\]])\/(?![/*])(?:\\.|[^/\\\n])*(evasion|magic resistance|legendary resistance|pack tactics|disciple of life|agonizing blast|two-weapon fighting|relentless rage|reliable talent)\b(?:\\.|[^/\\\n])*\/[a-z]*\s*\.(test|exec)\b/i;

// Hit points, conditions and turns change only through the game coordinator (a command: src/game/transition.js). What a
// write to a token's or the queue's field looks like, and what has a field of the same name but isn't a token.
const STATE_HOME = /^src\/(game\/|apps\/table\/game-coordinator\.js$)/;
const STATE_WRITES = [
  /(?<![\w$.])((?:[\w$]+\.)*[\w$]+)\.(hp|hpMax|thp|cond)\s*(?:=(?![=>])|[-+*/]=|\+\+|--|\.(?:push|splice|pop|shift|unshift|sort|reverse)\()/g,
  /\bdelete\s+((?:[\w$]+\.)*[\w$]+)\.(hp|hpMax|thp|cond)\b/g,
  /\bObject\.assign\(\s*([\w$.]+)\s*,\s*\{[^}]*?\b(hp|hpMax|thp|cond)\s*:/g,
  /(?<![\w$])((?:game\.|T\.|table\.)?CB)\.(on|started|round|ord|pos|wait|need)\s*(?:=(?![=>])|[-+]=|\+\+|--|\.(?:push|splice|pop|shift|unshift|sort|reverse|set|delete|clear)\()/g,
  /\bObject\.assign\(\s*((?:game\.)?CB)\s*,\s*\{\s*(\w+)/g,
];
const NOT_TOKENS = {
  'src/apps/table/dm/creatures.js': ['S'], // the Add Creatures form
  'src/apps/table/monsters/srd.js': ['d'], // what the form is about to place
  'src/apps/table/tokens/draw.js': ['OPTS'], // drawing options
  'src/plugins/dnd/dm.js': ['patch'], // a player's change to their sheet, on its way to the command
  'src/plugins/dnd/player.js': ['ME.st', 'pend'], // the player's own copy, shown until the DM's table answers
  'src/plugins/wind/tree-crowns.js': ['T'], // a tree's sway
  'src/rules/actions.js': ['t'], // an action bar tile
  'src/rules/class-read.js': ['o'], // an action bar tile
};

// Instruction files are read in every session, so they stay small. The private notes are checked where they sit beside this repo.
const CAPS = [['CLAUDE.md', 5], ['../tm-maps/CLAUDE.md', 9], ['../tm-maps/STATUS.md', 4]];

/** The code without its comments (strings are kept, so a `//` inside one is left alone). */
export function stripComments(source) {
  return source.replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|(^|[\s;{}(),])\/\/[^\n]*/g,
    (found, lead) => (found.startsWith('/*') ? found.replace(/[^\n]/g, '') : lead !== undefined ? lead : found));
}

export const codeLines = (source) => stripComments(source).split('\n').filter((line) => line.trim()).length;

/** The files one file imports when it loads (not `import()`), as repo paths. */
export function staticImports(path, source) {
  const found = [];
  for (const [, from] of stripComments(source).matchAll(/^\s*(?:import|export)\b(?:[^'";()]*\bfrom)?\s*['"](\.[^'"]+)['"]/gm)) {
    found.push(posix.normalize(posix.join(posix.dirname(path), from)));
  }
  return found;
}

/** Groups of files that import each other in a ring (Tarjan's strongly connected components), each sorted. */
export function importCycles(files) {
  const graph = new Map([...files].map(([path, source]) => [path, staticImports(path, source).filter((to) => files.has(to))]));
  const index = new Map(), low = new Map(), stack = [], onStack = new Set(), groups = [];
  const visit = (node) => {
    index.set(node, index.size);
    low.set(node, index.get(node));
    stack.push(node);
    onStack.add(node);
    for (const next of graph.get(node)) {
      if (!index.has(next)) {
        visit(next);
        low.set(node, Math.min(low.get(node), low.get(next)));
      } else if (onStack.has(next)) low.set(node, Math.min(low.get(node), index.get(next)));
    }
    if (low.get(node) !== index.get(node)) return;
    const group = [];
    let top;
    do {
      top = stack.pop();
      onStack.delete(top);
      group.push(top);
    } while (top !== node);
    if (group.length > 1 || graph.get(node).includes(node)) groups.push(group.sort());
  };
  for (const node of graph.keys()) if (!index.has(node)) visit(node);
  return groups.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

const isNumbered = (path) => /-\d+\.js$/.test(path);

/** Every broken rule as a line of text. `files`: repo path → source, for src/ (`.js` and `.css`). */
export function problemsIn(files, baseline = { numbered: [], cycles: [] }) {
  const problems = [];
  const scripts = new Map([...files].filter(([path]) => path.endsWith('.js')));
  for (const [path, source] of files) {
    const code = stripComments(source);
    if (/^src\/(rules|game)\//.test(path)) {
      const global = /(?<![.\w$'"])(document|window|localStorage|sessionStorage)\s*[.[(]/.exec(code);
      if (global) problems.push(`${path}: rules code is pure, but it uses ${global[1]}`);
      if (/\bfrom\s*['"][^'"]*(plugins|apps)\//.test(code)) problems.push(`${path}: rules code is pure, but it imports from plugins/ or apps/`);
    }
    for (const { what, use, find, homes } of HELPERS) {
      if (!homes.includes(path) && find.test(code)) problems.push(`${path}: ${what} of its own; use ${use}`);
    }
    if (!STATE_HOME.test(path)) for (const find of STATE_WRITES) for (const [, owner, field] of code.matchAll(find)) {
      if (!(NOT_TOKENS[path] || []).includes(owner)) problems.push(`${path}: writes ${owner}.${field} itself; send a command (game.dispatch from plugins/table-api.js in a plug-in, game from apps/table/game-link.js)`);
    }
    if (path.startsWith('src/plugins/') && path.endsWith('.js')) {
      const reach = /\bTABLE\b|(?<![\w$])vs\.[A-Za-z]|\{[^{}]*\bvs\b[^{}]*\}\s*=(?!=)/.exec(code);
      if (reach) problems.push(`${path}: reaches into the table (${reach[0].slice(0, 40)}); use a capability from src/plugins/table-api.js`);
      if (!/^\/\/ @ts-check$/m.test(source)) problems.push(`${path}: start it with // @ts-check (tsconfig.plugins.json)`);
    }
    const feature = !path.startsWith('src/rules/combat/') && FEATURE_TEXT.exec(code);
    if (feature) problems.push(`${path}: looks for "${feature[1]}" in text; use characterHas or monsterHas from src/rules/combat/features.js`);
    if (/backdrop-filter|backdropFilter/.test(code) && !BLUR_PAGES.test(path)) problems.push(`${path}: backdrop-filter only on the home page, Armoury, Bestiary and Rules`);
    if (isNumbered(path) && !baseline.numbered.includes(path)) problems.push(`${path}: name the file by its job, not a number`);
    if (path.endsWith('.js') && !ART.test(path) && !/^\/\/ Size: \S/.test(source)) {
      const lines = codeLines(source);
      if (lines > MAX_LINES) problems.push(`${path}: ${lines} lines of code (limit ${MAX_LINES}); split it, or say why on the first line: // Size: <why>`);
    }
  }
  for (const path of baseline.numbered) if (!files.has(path)) problems.push(`${path} is gone: take it off "numbered" in tools/health-baseline.json`);
  for (const group of importCycles(scripts)) {
    if (!baseline.cycles.some((known) => group.every((path) => known.includes(path)))) {
      const added = group.filter((path) => !baseline.cycles.flat().includes(path));
      problems.push(`a new import cycle: ${(added.length ? added : group).join(', ')} (in a ring of ${group.length} files)`);
    }
  }
  return problems;
}

/** The counts for STATUS.md. */
export function countsOf(files) {
  const lines = (folder) => [...files].filter(([path]) => path.startsWith(folder)).reduce((sum, [, source]) => sum + source.split('\n').length - 1, 0);
  const fields = new Set();
  for (const source of files.values()) for (const [, name] of stripComments(source).matchAll(/(?<![.\w$])vs\.([A-Za-z_$][\w$]*)/g)) fields.add(name);
  return {
    // the folders still kept in v63's load order (lint's moved list): stamp and ground art, scene drawing
    'moved-code lines': ['src/stamps/art/', 'src/stamps/kit/', 'src/terrain/art/', 'src/engine/scene/'].reduce((sum, folder) => sum + lines(folder), 0),
    'vs fields': fields.size,
    'numbered files': [...files.keys()].filter(isNumbered).length,
    'files in import cycles': importCycles(new Map([...files].filter(([path]) => path.endsWith('.js')))).flat().length,
  };
}

/** src/ as repo path → source; packed data and vendored code are left out. */
export function readSource(repo = REPO) {
  const files = new Map();
  const walk = (folder) => {
    for (const entry of readdirSync(join(repo, folder), { withFileTypes: true })) {
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        if (path !== 'src/vendor') walk(path);
      } else if (/\.(js|css)$/.test(entry.name) && !/-data\.js$/.test(entry.name)) files.set(path, readFileSync(join(repo, path), 'utf8').replace(/\r\n/g, '\n'));
    }
  };
  walk('src');
  return files;
}

function main() {
  const files = readSource();
  if (process.argv.includes('--baseline')) {
    const baseline = { numbered: [...files.keys()].filter(isNumbered).sort(), cycles: importCycles(new Map([...files].filter(([path]) => path.endsWith('.js')))) };
    writeFileSync(BASELINE, JSON.stringify(baseline, null, 1) + '\n');
  }
  const problems = problemsIn(files, JSON.parse(readFileSync(BASELINE, 'utf8')));
  for (const [file, kb] of CAPS) {
    const path = join(REPO, file);
    if (!existsSync(dirname(path)) || !existsSync(path)) continue;
    const size = readFileSync(path).length / 1024;
    if (size > kb) problems.push(`${file}: ${size.toFixed(1)} KB (limit ${kb} KB)`);
  }
  for (const problem of problems) console.error(problem);
  console.log(Object.entries(countsOf(files)).map(([name, count]) => `${name}: ${count.toLocaleString('en')}`).join(' · '));
  console.log(problems.length ? `Health: ${problems.length} problem${problems.length > 1 ? 's' : ''}.` : 'Health: all good.');
  if (problems.length) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
