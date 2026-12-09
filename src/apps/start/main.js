// The start page: where to go. TM0.9: the camp map as a dimmed picture behind it (a fixed picture made from the camp
// map once, so editing the real camp map never changes this page); the map file check is gone.
// TM1.0.4 (review, mockup 6): a short tagline instead of the release note, a Continue card for the map the DM table
// had open last, and big icons on the cards. No "join a game" card: players only ever use the DM's link.
import { iconSvg } from '../../ui/icons.js';
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { FRESH_KEY, bootPage, pageHref } from '../boot.js';
import CAMP_PICTURE from './camp-bg.webp';

const PAGES = [
  { page: 'editor', icon: 'edit', title: 'Map editor', text: 'Build and edit maps' },
  { page: 'table', icon: 'swords', title: 'DM table', text: 'Run a session' },
  { page: 'tv', icon: 'tv', title: 'Players’ TV', text: 'The second screen, in the same browser' },
  { page: 'bestiary', icon: 'book', title: 'Bestiary', text: 'Every monster, with its full stat block' }, // TM1.15.0
  { page: 'lab', icon: 'spark', title: 'Lab', text: 'Try every spell, attack and animation on a test grid' }, // TM1.0.7
  // TM1.9.0: the Lab's Custom mode (no GitHub key): the DM's own abilities, loaded into a game from Game → Custom abilities
  { page: 'lab', key: 'custom', q: '?custom=1', icon: 'star', title: 'Custom abilities', text: 'Make your own abilities for your games' },
];

/** The map the DM table had open last (its remembered session), or ''. */
function lastMap() {
  try {
    const text = createSettings({ onError: () => {} }).get('viewer-session', null);
    const session = typeof text === 'string' ? JSON.parse(text) : text;
    return session && typeof session.name === 'string' ? session.name.replace(/\.json$/i, '') : '';
  } catch {
    return '';
  }
}

const icon = (name, size) => {
  const span = el('span', { class: 'card-icon', attrs: { 'aria-hidden': 'true' } });
  span.innerHTML = iconSvg(name, size);
  return span;
};

document.documentElement.classList.add('home');
document.documentElement.style.setProperty('--home-picture', `url("${new URL(CAMP_PICTURE, import.meta.url).href}")`);
const main = mountShell({ title: 'Tabletop Map Editor', subtitle: 'Build battle maps. Run them at the table.' });
const last = lastMap();
if (last)
  main.append(el('div', { class: 'continue' }, [
    icon('map', 30),
    el('div', { class: 'continue-text' }, [el('small', { text: 'Continue' }), el('b', { text: last }), el('span', { text: 'Last opened at the DM table' })]),
    el('a', { class: 'btn', text: 'Map editor', attrs: { href: pageHref('editor') } }),
    el('a', { class: 'btn primary', text: 'Run at the table', attrs: { href: pageHref('table') }, data: { continue: 'table' } }),
  ]));
main.append(
  el('div', { class: 'card-row' }, PAGES.map(({ page, key, q, icon: name, title, text }) =>
    el('a', { class: 'card', attrs: { href: pageHref(page) + (q || '') }, data: { page: key || page } }, [icon(name, 28), el('h2', { text: title }), el('p', { text })]))),
);
// TM1.0.5: the plain Map editor and DM table cards open with no map (the editor's New / Open prompt, the table's
// Open a map / Load game card); only the Continue card's buttons bring the last map back. The page reads (and
// clears) this one-time note, so a reload of that page still gets its own remembered map.
main.querySelectorAll('.card[data-page="editor"], .card[data-page="table"]').forEach((card) =>
  card.addEventListener('click', () => {
    try {
      sessionStorage.setItem(FRESH_KEY, card.dataset.page);
    } catch {
      // the page opens as before
    }
  }));
// TM1.11.0: the Slots card (TM1.0.8) is gone: the Lab's Edit button opens the same slot editor
bootPage('start');
