// The start page: where to go. TM0.9: the camp map as a dimmed picture behind it (a fixed picture made from the camp
// map once, so editing the real camp map never changes this page); the map file check is gone.
import { APP_VERSION, MILESTONE } from '../../core/version.js';
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { bootPage, pageHref } from '../boot.js';
import CAMP_PICTURE from './camp-bg.webp';

const PAGES = [
  { page: 'editor', title: 'Map editor', text: 'Build and edit maps: stamps, walls, ground, levels and map settings.' },
  { page: 'table', title: 'DM table', text: 'Run a session: doors, dark rooms, traps, tokens, levels and the players’ screen.' },
  { page: 'tv', title: 'Players’ screen', text: 'Open on the TV or second monitor; it follows the DM table in the same browser.' },
];

document.documentElement.classList.add('home');
document.documentElement.style.setProperty('--home-picture', `url("${new URL(CAMP_PICTURE, import.meta.url).href}")`);
const main = mountShell({ title: 'Tabletop Map Editor', subtitle: `${APP_VERSION} · ${MILESTONE}` });
main.append(
  el('div', { class: 'card-row' }, PAGES.map(({ page, title, text }) =>
    el('a', { class: 'card', attrs: { href: pageHref(page) }, data: { page } }, [el('h2', { text: title }), el('p', { text })]))),
);
bootPage('start');
