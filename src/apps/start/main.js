// The start page: where to go. TM0.9: the camp map as a dimmed picture behind it (a fixed picture made from the camp
// map once, so editing the real camp map never changes this page); the map file check is gone.
// TM1.0.4 (review, mockup 6): a short tagline instead of the release note, a Continue card for the map the DM table
// had open last, and big icons on the cards.
// TM1.21.0 (B, K): Join a table with the DM's code, a Rules page, and the 4K size.
// TM1.22.0 (C): Host as DM picks a campaign first (campaigns-home.js, loaded when pressed); Your campaigns (the last 3
// played, each with Continue).
// TM1.23.0 (A): "Hero and list" (mockup project-docs/tm1/mockups/home-hero-final.html): on the left the title, Join a
// table (the big yellow button: players are new to the app), a quieter Host as DM with Join as TV beside it, and Your
// campaigns as cards with their map's picture; on the right one list (Map builder … Custom abilities), lined up with the
// left side. No campaigns yet: one "Start a campaign" card.
import { iconSvg } from '../../ui/icons.js';
import { el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { createSettings } from '../../core/settings.js';
import { FRESH_KEY, bootPage, pageHref } from '../boot.js';
import { backupReminder, readLastBackup } from '../../library/backup.js';
import CAMP_PICTURE from '../../ui/pictures/camp-bg.webp';
import { homeScale } from '../../ui/ui-scale.js';
import { joinCodeOf } from '../../net/join-code.js';
import { HOME_CSS } from './style.js';

// TM1.23.0 (A): the right-hand list, top to bottom (Lab is "The Lab" now)
const LIST = [
  { page: 'editor', icon: 'edit', title: 'Map builder', text: 'Build and edit maps' },
  { page: 'rules', icon: 'book', title: 'Rules', text: 'Conditions, spells, monsters and items' },
  { page: 'armoury', icon: 'shield', title: 'Armoury', text: 'Weapons, armour, items and potions' }, // TM1.20.0
  { page: 'bestiary', icon: 'dragon', title: 'Bestiary', text: 'Every monster, with its full stat block' }, // TM1.15.0
  { page: 'lab', icon: 'spark', title: 'The Lab', text: 'Try every spell, attack and animation' }, // TM1.0.7
  // TM1.9.0: the Lab's Custom mode (no GitHub key): the DM's own abilities, loaded into a game from Game → Custom abilities
  { page: 'lab', key: 'custom', q: '?custom=1', icon: 'star', title: 'Custom abilities', text: 'Make your own abilities for your games' },
];

const icon = (name, size = 24) => {
  const span = el('span', { attrs: { 'aria-hidden': 'true' } });
  span.innerHTML = iconSvg(name, size);
  return span;
};

document.documentElement.classList.add('home');
document.documentElement.style.setProperty('--home-picture', `url("${new URL(CAMP_PICTURE, import.meta.url).href}")`);
document.head.append(el('style', { text: HOME_CSS }));
// TM1.21.0 (B): as big on a 4K screen as on a 1080p one
const fit = () => document.documentElement.style.setProperty('--homeUi', homeScale(innerWidth, innerHeight));
fit();
addEventListener('resize', fit);
// the shell gives the version and the storage status (read by bootPage); the page itself is laid out below
const shellMain = mountShell({ title: 'Tabletop Map Editor', subtitle: 'Build battle maps. Run them at the table.' });
const shellFoot = shellMain.parentElement.querySelector('.shell-footer');

/** Join a table: paste the DM's code or the whole link; the DM still lets each player in. */
function joinForm() {
  const input = el('input', { attrs: { type: 'text', placeholder: 'Paste the code or link from your DM', 'aria-label': 'The code or link from your DM', autocomplete: 'off', spellcheck: 'false' } });
  const btn = el('button', { class: 'join-go', attrs: { type: 'submit', title: 'Join the table (Enter)' } }, [icon('login'), 'Join a table']);
  const form = el('form', { class: 'join-card', data: { page: 'join' } }, [input, btn]);
  const say = el('small', { class: 'join-say', text: 'Playing? Your DM sends you a code or link.', attrs: { 'aria-live': 'polite' } });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = joinCodeOf(input.value);
    if (!code) {
      say.textContent = 'That doesn’t look like a code: ask your DM to copy it again.';
      say.classList.add('bad');
      return input.focus();
    }
    location.href = pageHref('play') + '#join=' + code;
  });
  return [form, say];
}
const hostBtn = el('button', { class: 'homeHostBtn', data: { page: 'table' }, attrs: { type: 'button', title: 'Run a session at the DM table: pick a campaign first' } }, [icon('swords'), 'Host as DM']);
const tvLink = el('a', { data: { page: 'tv' }, text: 'Join as TV', attrs: { href: pageHref('tv'), title: 'This computer’s second screen (the same browser as the DM table)' } });
const campCards = el('div', { class: 'homeCards campRow', data: { row: 'campaigns' } });
const hero = el('div', { class: 'homeHero' }, [
  el('h1', {}, ['Tabletop', el('br'), el('em', { text: 'Map Editor' })]),
  el('p', { class: 'homeTag', text: 'Build battle maps. Run them at the table.' }),
  ...joinForm(),
  el('div', { class: 'homeHost' }, [hostBtn, el('small', {}, ['Second screen for in-person games? ', tvLink])]),
  el('small', { class: 'campsHead', text: 'Your campaigns' }),
]);
const allRow = el('div', { class: 'homeAll' }, [el('a', { data: { page: 'campaigns' }, text: 'All campaigns ›', attrs: { href: pageHref('campaigns'), title: 'Make, copy, export and archive your campaigns' } })]);
const list = el('nav', { class: 'homeList', attrs: { 'aria-label': 'More' } }, LIST.map((c) =>
  el('a', { class: 'homeGo', attrs: { href: pageHref(c.page) + (c.q || '') }, data: { page: c.key || c.page } }, [icon(c.icon, 34), el('b', { text: c.title }), el('small', { text: c.text })])));
const foot = el('div', { class: 'homeFoot' }, [...shellFoot.children]);
const page = el('div', { class: 'homePage' }, [el('div', { class: 'homeWrap' }, [hero, campCards, allRow, list]), foot]);
shellMain.closest('.shell').replaceWith(page);
const main = foot; // the store and backup lines go in the footer, after the version

const campHome = () => import('./campaigns-home.js');
const openPicker = () => campHome().then((m) => m.openPicker());
/** No campaigns yet: one card the size of a campaign card, which opens the same picker as Host as DM. */
function startCard() {
  const pic = el('span', { class: 'mapThumb', attrs: { 'aria-hidden': 'true' } });
  pic.innerHTML = iconSvg('plus', 26);
  campCards.replaceChildren(el('button', { class: 'campCard campStart first', data: { page: 'start-campaign' }, attrs: { type: 'button', title: 'Make your first campaign, then host it' }, on: { click: openPicker } },
    [pic, el('div', { class: 'cTxt' }, [el('small', { text: 'New here?' }), el('b', { text: 'Start a campaign' }), el('p', { text: 'A party, its NPCs, its maps and a journal' })])]));
}
// TM1.22.0 (C): Your campaigns, only once this browser has a campaign (the first visit stays small: tests/e2e/budgets.test.mjs)
const knowsCamps = createSettings({ onError: () => {} });
if (knowsCamps.get('has-campaigns', null) || knowsCamps.get('campaign', null)) {
  campHome().then((m) => m.fillCards(campCards)).then((n) => n || startCard()).catch((e) => {
    console.error(e);
    startCard();
  });
} else startCard();
hostBtn.addEventListener('click', (e) => {
  e.preventDefault();
  openPicker();
});
// TM1.0.5: the plain Map builder opens with no map (the editor's New / Open prompt); the page reads (and clears) this
// one-time note, so a reload of that page still gets its own remembered map.
list.querySelectorAll('[data-page="editor"]').forEach((link) =>
  link.addEventListener('click', () => {
    try {
      sessionStorage.setItem(FRESH_KEY, link.dataset.page);
    } catch {
      // the page opens as before
    }
  }));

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
