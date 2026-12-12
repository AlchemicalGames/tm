// Entry for the single-file backup build: every page in one file, chosen by the address's #part.
const PAGES = {
  '': () => import('./start/main.js'),
  editor: () => import('./editor/main.js'),
  table: () => import('./table/main.js'),
  tv: () => import('./tv/main.js'),
  play: () => import('./player/main.js'),
  lab: () => import('./lab/main.js'),
  bestiary: () => import('./bestiary/main.js'), // TM1.15.0
  armoury: () => import('./armoury/main.js'), // TM1.20.0
  rules: () => import('./rules/main.js'), // TM1.21.0
  campaigns: () => import('./campaigns/main.js'), // TM1.22.0
};

const pageName = () => globalThis.location.hash.replace(/^#/, '').split('=')[0];

(PAGES[pageName()] || PAGES[''])();
globalThis.addEventListener('hashchange', () => globalThis.location.reload());
