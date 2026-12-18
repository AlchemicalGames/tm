// The architecture layers. Each folder under src/ may import only from the folders listed for it
// (and from itself). eslint.config.mjs turns this table into lint rules, so a wrong import fails
// the build.
export const LAYERS = {
  core: [],
  model: ['core'],
  stamps: ['core', 'terrain'],
  terrain: ['core', 'stamps'],
  rules: ['core', 'model', 'stamps', 'terrain'],
  game: ['core', 'model', 'rules'],
  engine: ['core', 'model', 'stamps', 'terrain', 'rules'],
  net: ['core', 'model', 'rules'],
  library: ['core', 'model'],
  ui: ['core'],
  plugins: ['core', 'model', 'stamps', 'terrain', 'rules', 'engine', 'net', 'library', 'ui'],
  viewer: ['core', 'model', 'stamps', 'terrain', 'rules', 'engine', 'ui', 'plugins'],
  apps: ['core', 'model', 'stamps', 'terrain', 'rules', 'engine', 'net', 'library', 'ui', 'plugins', 'game', 'viewer'],
};

/** Folders a file in `layer` must not import from. */
export function forbiddenFor(layer) {
  return Object.keys(LAYERS).filter((other) => other !== layer && !LAYERS[layer].includes(other));
}
