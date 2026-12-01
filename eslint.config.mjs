import js from '@eslint/js';
import globals from 'globals';
import { LAYERS, forbiddenFor } from './tools/layers.mjs';

const sharedRules = {
  'no-shadow': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
  'no-var': 'error',
  'prefer-const': 'error',
  eqeqeq: 'error',
  'max-lines': ['error', { max: 800, skipBlankLines: false, skipComments: false }],
};

// One block per layer: no imports from layers it may not use, and no packages (the app has no
// runtime dependencies; anything vendored lives in src/vendor/).
const layerRules = Object.keys(LAYERS).map((layer) => {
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
  return {
    files: [`src/${layer}/**/*.js`],
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  };
});

export default [
  { ignores: ['dist/**', 'dist-single/**', 'node_modules/**', 'src/vendor/**', 'tests/golden/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.browser },
    rules: sharedRules,
  },
  ...layerRules,
  {
    files: ['tools/**/*.mjs', 'tests/**/*.mjs', '*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules: sharedRules,
  },
];
