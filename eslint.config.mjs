import js from '@eslint/js';
import globals from 'globals';
import { LAYERS, forbiddenFor } from './tools/layers.mjs';

const sharedRules = {
  'no-shadow': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
  'no-var': 'error',
  'prefer-const': 'error',
  eqeqeq: 'error',
  // a nudge; tools/health.mjs fails the build over the limit unless the first line says why (// Size: <why>)
  'max-lines': ['warn', { max: 1000, skipBlankLines: true, skipComments: true }],
};

// Folders holding code moved from v63 (stamp and ground art, scene drawing, the editor's tools and panels). Everything else imports them
// through their index.js, which loads the files in the order v63 ran them.
const MOVED = ['src/stamps/art', 'src/stamps/kit', 'src/terrain/art', 'src/engine/scene', 'src/apps/editor/v63', 'src/apps/table/v63', 'src/apps/table/remote'];
const movedGlobs = MOVED.map((folder) => `${folder}/**/*.js`);

// One block per layer: no imports from layers it may not use, and no packages (the app has no
// runtime dependencies; anything vendored lives in src/vendor/).
function importPatterns(layer, insideMoved) {
  const forbidden = forbiddenFor(layer);
  const patterns = [{
    regex: '^[^./]',
    message: 'App code must not import packages. Vendored code goes in src/vendor/.',
  }];
  if (forbidden.length) {
    patterns.push({
      regex: `^(\\.\\.?/)+(src/)?(${forbidden.join('|')})/`,
      message: `The "${layer}" layer may only import from: ${['itself', ...LAYERS[layer]].join(', ')}.`,
    });
  }
  if (!insideMoved) {
    patterns.push({
      regex: '/(stamps/(art|kit)|terrain/art|engine/scene|v63)/(?!index\\.js$)',
      message: 'Import moved v63 code through its index.js (stamps/art/index.js, engine/scene/index.js or apps/editor/v63/index.js or apps/table/v63/index.js), which keeps the load order.',
    });
  }
  return patterns;
}
const layerRules = Object.keys(LAYERS).flatMap((layer) => [
  {
    files: [`src/${layer}/**/*.js`],
    rules: { 'no-restricted-imports': ['error', { patterns: importPatterns(layer, false) }] },
  },
  {
    files: movedGlobs.filter((glob) => glob.startsWith(`src/${layer}/`)),
    rules: { 'no-restricted-imports': ['error', { patterns: importPatterns(layer, true) }] },
  },
]).filter((block) => block.files.length);

// Moved code keeps v63's own style, so the style rules are off there. Undefined names and
// layer imports still apply.
const movedRules = {
  files: movedGlobs,
  rules: {
    'no-shadow': 'off', 'no-unused-vars': 'off', 'prefer-const': 'off', eqeqeq: 'off', 'no-empty': 'off',
    'no-useless-assignment': 'off', 'no-control-regex': 'off',
  },
};

// TM0.6: the effects plug-ins. Their parts (src/plugins/<name>/*.js) are moved v63 code: the same relaxed style rules.
// A plug-in reaches another plug-in only through that plug-in's index.js, and the table only through table-api.js.
const PLUGIN_PARTS = ['src/plugins/*/*.js'];
const pluginRules = [
  { files: PLUGIN_PARTS, ignores: ['src/plugins/*/index.js'], rules: movedRules.rules },
  {
    files: ['src/plugins/**/*.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
        ...importPatterns('plugins', false),
        { regex: '^\\.\\./(?!table-api\\.js$|host\\.js$)[\\w-]+/(?!index\\.js$)', message: 'Reach another plug-in only through its index.js.' },
      ] }],
    },
  },
];

// Only the frame scheduler may ask the browser for a frame, so that nothing draws when nothing moves.
const oneScheduler = {
  files: ['src/**/*.js'],
  ignores: ['src/engine/scheduler.js'],
  rules: {
    'no-restricted-globals': ['error', { name: 'requestAnimationFrame', message: 'Use the frame scheduler (src/engine/scheduler.js).' }],
    'no-restricted-properties': ['error', { property: 'requestAnimationFrame', message: 'Use the frame scheduler (src/engine/scheduler.js).' }],
  },
};

// Stamp and ground art is drawing code: long on purpose.
const longArt = { files: ['src/stamps/art/**/*.js', 'src/terrain/art/**/*.js'], rules: { 'max-lines': 'off' } };

// Rules and the game's state changes are pure: no page, no browser storage (imports from plugins and apps are barred by the layers above). After
// oneScheduler, whose global it repeats, since a later block replaces the rule.
const pureRules = {
  files: ['src/rules/**/*.js', 'src/game/**/*.js'],
  rules: {
    'no-restricted-globals': ['error', 'document', 'window', 'localStorage', 'sessionStorage', 'requestAnimationFrame'],
    'no-restricted-properties': ['error', ...['document', 'window', 'localStorage', 'sessionStorage'].map((property) => ({ object: 'globalThis', property })), { property: 'requestAnimationFrame' }],
  },
};

// Glass blur (backdrop-filter) slows every frame drawn under it: only the home page, Armoury, Bestiary and Rules keep it.
const blurMsg = 'backdrop-filter only on the home page, Armoury, Bestiary and Rules (it slows drawing).';
const noBlur = {
  files: ['src/**/*.js'],
  ignores: ['src/apps/start/**', 'src/apps/armoury/**', 'src/apps/bestiary/**', 'src/apps/rules/**', 'src/ui/page-look.js'],
  rules: {
    'no-restricted-syntax': ['error', { selector: 'Literal[value=/backdrop-filter|backdropFilter/]', message: blurMsg }, { selector: 'TemplateElement[value.raw=/backdrop-filter/]', message: blurMsg }, { selector: 'MemberExpression[property.name="backdropFilter"]', message: blurMsg }],
  },
};

export default [
  { ignores: ['dist/**', 'dist-single/**', 'node_modules/**', 'src/vendor/**', 'tests/golden/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: globals.browser },
    rules: sharedRules,
  },
  ...layerRules,
  movedRules,
  ...pluginRules,
  oneScheduler,
  pureRules,
  longArt,
  noBlur,
  {
    files: ['tests/helpers/picture-page.js'], // runs in the browser during the picture tests
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: globals.browser },
    rules: sharedRules,
  },
  {
    files: ['tools/**/*.mjs', 'tests/**/*.mjs', '*.mjs'],
    languageOptions: { ecmaVersion: 2025, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules: sharedRules,
  },
];
