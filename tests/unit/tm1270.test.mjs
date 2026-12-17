// TM1.27.0: the shared helpers (one HTML escape, one ability modifier, one die) give what their old copies gave, and the
// health check catches what it says it does.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import { mod, signed } from '../../src/core/ability.js';
import { rollDie, seededRandom } from '../../src/core/random.js';
import { mod as rulesMod } from '../../src/rules/character.js';
import { rollHitDice } from '../../src/rules/hit-dice.js';
import { esc } from '../../src/ui/html.js';
import { validateContent } from '../../tools/validate-content.mjs';
import { codeLines, importCycles, problemsIn, readSource, staticImports, stripComments } from '../../tools/health.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const files = (o) => new Map(Object.entries(o));

test('esc: all five characters, nothing for a missing value, 0 and false kept', () => {
  assert.equal(esc(`<b title="it's">&</b>`), '&lt;b title=&quot;it&#39;s&quot;&gt;&amp;&lt;/b&gt;');
  assert.equal(esc(null), '');
  assert.equal(esc(undefined), '');
  assert.equal(esc(0), '0');
  assert.equal(esc(false), 'false');
  assert.equal(esc('&amp;'), '&amp;amp;', 'never guesses that text is already escaped');
});

test('mod and signed: every score, as number or text', () => {
  for (let s = 1; s <= 30; s++) {
    assert.equal(mod(s), Math.floor((s - 10) / 2));
    assert.equal(mod(String(s)), mod(s));
  }
  assert.equal(rulesMod, mod, 'rules/character.js passes the same one on');
  assert.deepEqual([signed(mod(15)), signed(mod(10)), signed(mod(7))], ['+2', '+0', '−2']);
});

test('hit dice roll what the table\'s own roller rolled, number for number', () => {
  const old = (hd, random) => { // as it was in apps/table/v63/monsters.js up to TM1.26.1
    const m = String(hd || '').replace(/\s+/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/);
    if (!m) return 0;
    let s = +(m[3] || 0);
    for (let i = 0; i < +m[1]; i++) s += 1 + Math.floor(random() * +m[2]);
    return Math.max(1, s);
  };
  for (const hd of ['2d6', '19d12+133', '33d20 + 330', '1d4-1', '1d4-9', '60d8', '', null, 'lots']) {
    for (let seed = 1; seed <= 25; seed++) assert.equal(rollHitDice(hd, seededRandom(seed)), old(hd, seededRandom(seed)), `${hd}, seed ${seed}`);
  }
  assert.deepEqual([rollDie(6, () => 0), rollDie(6, () => 0.9999)], [1, 6]);
});

test('health: the code as it is passes', () => {
  assert.deepEqual(problemsIn(readSource(), JSON.parse(readFileSync(REPO + 'tools/health-baseline.json', 'utf8'))), []);
});

test('health: each rule catches its offender', () => {
  const one = (path, source, baseline) => problemsIn(files({ [path]: source }), baseline).join('\n');
  assert.match(one('src/rules/x.js', 'export const w = window.innerWidth;'), /rules code is pure/);
  assert.match(one('src/rules/x.js', `import { game } from '../plugins/table-api.js';`), /imports from plugins/);
  assert.equal(one('src/rules/x.js', '// the window.\nexport const a = { window: 1 };'), '');
  assert.match(one('src/ui/x.js', `const e = (s) => s.replace('<', '&lt;');`), /HTML escape/);
  assert.match(one('src/ui/x.js', 'const m = Math.floor((s - 10) / 2);'), /ability modifier/);
  assert.match(one('src/ui/x.js', 'const d = 1 + Math.floor(Math.random() * 6);'), /die roll/);
  assert.match(one('src/ui/x.css', '.a{backdrop-filter:blur(2px)}'), /backdrop-filter/);
  assert.equal(one('src/ui/page-look.js', 'const c = `.a{backdrop-filter:blur(2px)}`;'), '');
  assert.match(one('src/ui/thing-2.js', ''), /by its job/);
  assert.equal(one('src/ui/thing-2.js', '', { numbered: ['src/ui/thing-2.js'], cycles: [] }), '');
  assert.match(one('src/ui/x.js', '', { numbered: ['src/ui/gone-2.js'], cycles: [] }), /take it off/);
  const long = 'let a = 1;\n'.repeat(1001);
  assert.match(one('src/ui/x.js', long), /1001 lines of code/);
  assert.equal(one('src/ui/x.js', '// Size: one long table\n' + long), '');
  assert.equal(one('src/stamps/art/x.js', long), '');
});

test('health: a new import ring fails, a known one passes until a file joins it', () => {
  const ring = { 'src/ui/a.js': `import './b.js';`, 'src/ui/b.js': `export { x } from './a.js';` };
  const known = { numbered: [], cycles: [['src/ui/a.js', 'src/ui/b.js']] };
  assert.match(problemsIn(files(ring)).join(), /new import cycle/);
  assert.deepEqual(problemsIn(files(ring), known), []);
  assert.match(problemsIn(files({ ...ring, 'src/ui/b.js': `import './c.js';`, 'src/ui/c.js': `import './a.js';` }), known).join(), /new import cycle: src\/ui\/c\.js/);
  assert.deepEqual(importCycles(files({ 'src/ui/a.js': `const b = () => import('./b.js');`, 'src/ui/b.js': `import './a.js';` })), [], 'a lazy import is no ring');
});

test('health: comments are left out, strings and web addresses are not', () => {
  assert.equal(stripComments(`const a = 'http://x'; // note\n/* two\nlines */const b = \`//\`;`), `const a = 'http://x'; \n\nconst b = \`//\`;`);
  assert.equal(codeLines('// one\n\nlet a;\n/* x */\nlet b;\n'), 2);
  assert.deepEqual(staticImports('src/ui/a.js', `import {\n  x,\n} from '../core/x.js';\nimport './b.js';\nexport * from './c.js';\n// import './d.js';\n`), ['src/core/x.js', 'src/ui/b.js', 'src/ui/c.js']);
});

test('docs/architecture.md names only files that exist, and its links lead somewhere', () => {
  const text = readFileSync(REPO + 'docs/architecture.md', 'utf8');
  const paths = [...text.matchAll(/`((?:[\w.-]+\/)+(?:[\w.-]+\.(?:m?js|json|yml))?)`/g)].map((m) => m[1]);
  assert.ok(paths.length > 100);
  const general = ['src/', 'tests/', 'tools/', 'v63/', 'dist/', 'schemas/']; // named as kinds of folder, not as one place
  for (const path of paths) if (!general.includes(path)) assert.ok(existsSync(REPO + (/^(tests|tools|schemas|\.github)\//.test(path) ? '' : 'src/') + path), path);
  const heads = [...text.matchAll(/^## (.*)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\w\s-]/g, '').replace(/ /g, '-'));
  for (const [, anchor] of text.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(heads.includes(anchor), anchor);
});

test('lint: rules/ may not touch the page or browser storage', async () => {
  const eslint = new ESLint({ cwd: REPO });
  const ids = async (path, text) => (await eslint.lintText(text, { filePath: path }))[0].messages.map((m) => m.ruleId);
  for (const name of ['document', 'window', 'localStorage', 'sessionStorage']) {
    assert.ok((await ids('src/rules/example.js', `export const a = ${name};\n`)).includes('no-restricted-globals'), name);
    assert.ok((await ids('src/rules/example.js', `export const a = globalThis.${name};\n`)).includes('no-restricted-properties'), name);
  }
  assert.ok((await ids('src/rules/example.js', 'requestAnimationFrame(() => {});\n')).includes('no-restricted-globals'), 'the one-scheduler rule still holds there');
  assert.deepEqual(await ids('src/ui/example.js', 'export const a = document.body;\n'), []);
});

test('the library check: a good library passes; each kind of mistake is named', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tm1270-'));
  const put = (path, value) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), typeof value === 'string' ? value : JSON.stringify(value));
  };
  try {
    const map = { cols: 10, rows: 8, objects: [{}, {}] };
    const campaign = { id: 'test-abc', nm: 'Test', map: { name: 'Cave', id: 'cave-1' } };
    put('maps/cave-1.json', map);
    put('maps/index.json', [{ id: 'cave-1', cols: 10, rows: 8, count: 2 }]);
    put('campaigns/index.json', [{ id: 'test-abc', nm: 'Test', map: 'Cave', mid: 'cave-1' }]);
    put('campaigns/test-abc/campaign.json', campaign);
    put('slots/books.slots.json', { slots: [{ id: 'a', name: 'A', src: 'TEST', kind: 'feat', when: 'passive' }] });
    assert.deepEqual(validateContent(dir), { problems: [], checked: 5 });
    put('maps/index.json', [{ id: 'cave-1', cols: 10, rows: 8, count: 1 }, { id: 'gone-2', cols: 1, rows: 1, count: 0 }]);
    put('maps/extra-3.json', map);
    put('campaigns/test-abc/campaign.json', { ...campaign, map: { name: 'Hill', id: 'hill-9' } });
    put('slots/books.slots.json', { slots: [{ id: 'a', name: 'A', hit: [{ b: 'nonsense' }] }, { id: 'a' }] });
    put('rules/x.json', '{ "a": ');
    const text = validateContent(dir).problems.join('\n');
    for (const want of [/cave-1 says count 1, the map has 2/, /gone-2 has no map file/, /extra-3\.json: not in maps/, /hill-9 isn't in maps/, /mid "cave-1", the campaign has "hill-9"/, /unknown block "nonsense"/, /a: no name/, /a is there twice/, /x\.json: not valid JSON/]) assert.match(text, want);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
