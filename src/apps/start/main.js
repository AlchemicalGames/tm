// The start page: where to go, and a check that a map file opens, saves back unchanged and draws.
import { APP_VERSION, MILESTONE } from '../../core/version.js';
import { MapFileError } from '../../model/map.js';
import { clear, el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { bootPage, pageHref } from '../boot.js';

const PAGES = [
  { page: 'editor', title: 'Map editor', text: 'Build and edit maps: stamps, walls, ground, levels and map settings.' },
  { page: 'table', title: 'DM table', text: 'Run a session: doors, dark rooms, traps, tokens, levels and the players’ screen.' },
  { page: 'tv', title: 'Players’ screen', text: 'Open on the TV or second monitor; it follows the DM table in the same browser.' },
];

function mapCheckSection() {
  const results = el('ul', { class: 'result', id: 'map-check-result' });
  const previewHolder = el('div', { class: 'preview', id: 'map-preview-holder' });

  async function check(file) {
    clear(results);
    clear(previewHolder);
    delete previewHolder.dataset.preview;
    let outcome;
    let checker = null;
    try {
      // the stamp art and the engine are fetched now, not with the start page
      checker = await import('./map-check.js');
      outcome = checker.describeMapFile(await file.text());
    } catch (error) {
      const message = error instanceof MapFileError ? error.message : 'That file couldn’t be checked.';
      outcome = { ok: false, lines: [{ bad: true, text: message }] };
    }
    results.dataset.ok = outcome.ok ? 'yes' : 'no';
    results.append(el('li', { text: file.name + ':' }));
    for (const line of outcome.lines) results.append(el('li', { text: line.text, class: line.bad ? 'bad' : '' }));
    if (outcome.map) checker.showMapPreview(previewHolder, outcome.map, file.name);
  }

  const input = el('input', {
    id: 'map-check-file',
    attrs: { type: 'file', accept: '.json,application/json' },
    on: { change: () => input.files[0] && check(input.files[0]) },
  });
  const drop = el('div', { class: 'drop' }, [
    el('p', { text: 'Choose a map file from the current app, or drop one here. Nothing is uploaded; the file stays on this computer.' }),
    input,
    results,
    previewHolder,
  ]);
  drop.addEventListener('dragover', (event) => {
    event.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('over');
    if (event.dataTransfer.files[0]) check(event.dataTransfer.files[0]);
  });
  return el('section', { class: 'section' }, [el('h2', { text: 'Check and view a map file' }), drop]);
}

const main = mountShell({ title: 'Tabletop Map Editor', subtitle: `${APP_VERSION} · ${MILESTONE}` });
main.append(
  el('div', { class: 'card-row' }, PAGES.map(({ page, title, text }) =>
    el('a', { class: 'card', attrs: { href: pageHref(page) }, data: { page } }, [el('h2', { text: title }), el('p', { text })]))),
  el('p', { class: 'note', text: 'This is the rebuild in progress. The current app is unchanged and still the one to use for sessions.' }),
  mapCheckSection(),
);
bootPage('start');
