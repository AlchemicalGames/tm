// The start page: where to go. TM0.9: the camp map as a dimmed picture behind it (a fixed picture made from the camp
// map once, so editing the real camp map never changes this page); the map file check is gone.
// TM1.0.4 (review, mockup 6): a short tagline instead of the release note, a Continue card for the map the DM table
// had open last, and big icons on the cards.
// TM1.21.0 (B, K): three labelled rows (Play, Explore, Editors), Join a table with the DM's code, a Rules page, one
// Continue button (the newer of the table's own memory and the last Save session), and the 4K size.
import { iconSvg } from '../../ui/icons.js';
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { FRESH_KEY, bootPage, pageHref } from '../boot.js';
import { backupReminder, readLastBackup } from '../../library/backup.js';
import CAMP_PICTURE from './camp-bg.webp';
import { homeScale } from '../../ui/ui-scale.js';
import { joinCodeOf } from '../../net/join-code.js';
import { continueChoice } from './continue.js';

// TM1.21.0 (B): three rows, each with a heading that says who it's for
const ROWS = [
  { k: 'play', icon: 'users', title: 'Play', text: 'run or join a game', cards: [
    { page: 'table', icon: 'swords', title: 'Host as DM', text: 'Run a session at the DM table' },
    { join: true },
    { page: 'tv', icon: 'tv', title: 'Join as TV', text: 'This computer’s second screen (the same browser as the DM table)' },
  ] },
  { k: 'explore', icon: 'compass', title: 'Explore', text: 'look things up and try them', cards: [
    { page: 'rules', icon: 'book', title: 'Rules', text: 'Rules, conditions, spells, monsters and items' },
    { page: 'lab', icon: 'spark', title: 'Lab', text: 'Try every spell, attack and animation on a test grid' }, // TM1.0.7
    { page: 'bestiary', icon: 'skull', title: 'Bestiary', text: 'Every monster, with its full stat block' }, // TM1.15.0
    { page: 'armoury', icon: 'shield', title: 'Armoury', text: 'Weapons, armour, items and potions for your games' }, // TM1.20.0
  ] },
  { k: 'editors', icon: 'hammer', title: 'Editors', text: 'make your own maps and abilities', cards: [
    { page: 'editor', icon: 'edit', title: 'Map builder', text: 'Build and edit maps' },
    // TM1.9.0: the Lab's Custom mode (no GitHub key): the DM's own abilities, loaded into a game from Game → Custom abilities
    { page: 'lab', key: 'custom', q: '?custom=1', icon: 'star', title: 'Custom abilities', text: 'Make your own abilities for your games' },
  ] },
];

const readJson = (name) => {
  try {
    const v = createSettings({ onError: () => {} }).get(name, null);
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return null;
  }
};
/** The map the DM table had open last (its remembered session: name, when), or null. */
function lastMap() {
  const s = readJson('viewer-session');
  return s && typeof s.name === 'string' ? { name: s.name.replace(/\.json$/i, ''), at: +s.at || 0 } : null;
}

const icon = (name, size) => {
  const span = el('span', { class: 'card-icon', attrs: { 'aria-hidden': 'true' } });
  span.innerHTML = iconSvg(name, size);
  return span;
};

document.documentElement.classList.add('home');
document.documentElement.style.setProperty('--home-picture', `url("${new URL(CAMP_PICTURE, import.meta.url).href}")`);
// TM1.21.0 (B): as big on a 4K screen as on a 1080p one
const fit = () => document.documentElement.style.setProperty('--homeUi', homeScale(innerWidth, innerHeight));
fit();
addEventListener('resize', fit);
const main = mountShell({ title: 'Tabletop Map Editor', subtitle: 'Build battle maps. Run them at the table.' });
// TM1.21.0 (K): one Continue button: the newer of the map as the table left it here and the last Save session
const carryOn = continueChoice(lastMap(), readJson('session-saved'));
if (carryOn)
  main.append(el('div', { class: 'continue' }, [
    icon('map', 30),
    el('div', { class: 'continue-text' }, [el('small', { text: 'Continue' }), el('b', { text: carryOn.name }), el('span', { text: carryOn.tip })]),
    el('a', { class: 'btn', text: 'Map builder', attrs: { href: pageHref('editor') } }),
    el('a', { class: 'btn primary', text: 'Continue', attrs: { href: pageHref('table'), title: carryOn.tip }, data: { continue: carryOn.kind },
      on: { click: () => {
        if (carryOn.kind !== 'resume') return;
        try {
          sessionStorage.setItem('tm1:resume', '1'); // TM1.18.0 (D4): the DM table reads this one-time note (dnd RESUME_KEY)
        } catch {
          // the table opens the last map instead
        }
      } } }),
  ]));

/** Join a table: paste the DM's code or the whole link; the DM still lets each player in. */
function joinCard() {
  const input = el('input', { attrs: { type: 'text', placeholder: 'Paste the code or link', 'aria-label': 'The code or link from your DM', autocomplete: 'off', spellcheck: 'false' } });
  const say = el('small', { class: 'join-say', attrs: { 'aria-live': 'polite' } });
  const btn = el('button', { class: 'join-go', text: 'Join', attrs: { type: 'submit', title: 'Join the table (Enter)' } });
  const form = el('form', { class: 'card join-card', data: { page: 'join' } }, [icon('login', 28), el('h2', { text: 'Join a table' }), el('p', { text: 'The code from your DM' }),
    el('div', { class: 'join-row' }, [input, btn]), say]);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = joinCodeOf(input.value);
    if (!code) {
      say.textContent = 'That doesn’t look like a code: ask your DM to copy it again.';
      return input.focus();
    }
    location.href = pageHref('play') + '#join=' + code;
  });
  return form;
}
for (const R of ROWS)
  main.append(el('section', { class: 'home-row', data: { row: R.k } }, [
    el('h2', { class: 'row-head' }, [icon(R.icon, 18), el('b', { text: R.title }), el('span', { text: R.text })]),
    el('div', { class: 'card-row' }, R.cards.map((c) => (c.join ? joinCard() :
      el('a', { class: 'card', attrs: { href: pageHref(c.page) + (c.q || '') }, data: { page: c.key || c.page } }, [icon(c.icon, 28), el('h2', { text: c.title }), el('p', { text: c.text })])))),
  ]));
// TM1.0.5: the plain Map builder and Host as DM cards open with no map (the editor's New / Open prompt, the table's
// Open a map / Load game card); only the Continue button brings the last map back. The page reads (and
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

// TM1.16.0: where your things are saved. The first time in this browser (no choice kept yet) the choice opens by itself;
// afterwards a line under the cards says where, with Change (and Allow when the browser wants the folder's OK again).
const homeSettings = createSettings({ onError: () => {} });
let store = null;
const loadStore = () => (store ||= Promise.all([import('../../library/store.js'), import('../shared/library-dialogs.js'), import('../shared/styles.js')])
  .then(([s, d, css]) => {
    const style = document.createElement('style');
    style.textContent = css.V63_LIBRARY_CSS + css.HOME_LIBRARY_CSS;
    document.head.append(style);
    const library = s.createStore({ settings: homeSettings });
    return { library, dialogs: d.createLibraryDialogs({ library }) };
  }));
const storeLine = el('p', { class: 'store-line' });
const backupLine = el('p', { class: 'store-line backup-line' }); // TM1.20.0 (C)
backupLine.hidden = true;
main.append(storeLine, backupLine);
const NAMES = { folder: 'a folder on this computer', browser: 'this browser', github: 'a GitHub repo' };
async function showStore() {
  const kind = homeSettings.get('store', null);
  const change = el('button', { class: 'store-btn', text: kind ? 'Change' : 'Choose', attrs: { type: 'button', title: 'Where your maps, party and custom abilities are saved' },
    on: { click: () => openStore(!kind) } });
  // TM1.20.0 (B): nothing opens by itself; until a choice is made things are kept in this browser, and the first save asks
  storeLine.replaceChildren(el('span', { text: kind ? 'Your things are saved in ' + (NAMES[kind] || kind) : 'Where your things are saved: not chosen yet (kept in this browser for now) ·' }), change);
  showBackup(kind);
  if (kind !== 'folder') return;
  const { library } = await loadStore();
  const name = await library.folderName().catch(() => '');
  if (name) storeLine.firstChild.textContent = 'Your things are saved in the folder “' + name + '”';
  if (await library.needsAllow().catch(() => false)) {
    const allow = el('button', { class: 'store-btn primary', text: 'Allow folder', attrs: { type: 'button', title: 'The browser asks once after it restarts before this page may use your folder' },
      on: { click: async () => {
        if (await library.allow()) showStore();
      } } });
    storeLine.append(allow);
  }
}
async function openStore(first) {
  const { dialogs } = await loadStore();
  dialogs.settingsDialog(() => showStore(), { first });
}
/** TM1.20.0 (C): only for things kept in this browser: never backed up, or over 7 days ago → a line with Download all. */
function showBackup(kind) {
  const say = backupReminder(kind, readLastBackup());
  backupLine.hidden = !say;
  if (!say) return backupLine.replaceChildren();
  const note = el('span', { text: say + ' ·' });
  const go = el('button', { class: 'store-btn', text: 'Download all', attrs: { type: 'button', title: 'Save everything (maps, characters, NPCs, sessions, the Armoury…) to your computer as one .zip' },
    on: { click: async () => {
      go.disabled = true;
      const { dialogs } = await loadStore();
      try {
        const r = await dialogs.downloadAll((text) => (note.textContent = text));
        note.textContent = r.status === 'saved' ? 'Backed up just now.' : r.status === 'empty' ? 'Nothing to back up yet.' : 'Couldn’t make the backup.';
        if (r.status === 'saved') go.remove();
      } catch {
        note.textContent = 'Couldn’t make the backup.';
      }
      go.disabled = false;
    } } });
  backupLine.replaceChildren(note, go);
}
showStore();
bootPage('start');
