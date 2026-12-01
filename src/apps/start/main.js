// The start page: where to go, and a check that a map file opens and saves back unchanged.
import { APP_VERSION, MILESTONE } from '../../core/version.js';
import { MapFileError, loadMap, mapSummary, saveMap, withoutTm1Additions } from '../../model/map.js';
import { mapCatalog } from '../../stamps/map-catalog.js';
import { clear, el } from '../../ui/dom.js';
import { mountShell } from '../../ui/shell.js';
import { bootPage, pageHref } from '../boot.js';

const PAGES = [
  { page: 'editor', title: 'Map editor', text: 'Build and edit maps. Arrives in TM0.3.' },
  { page: 'table', title: 'DM table', text: 'Run a session and the players’ screen. Arrives in TM0.4.' },
];

const levelLabel = (levelNumber) => (levelNumber > 0 ? '+' + levelNumber : String(levelNumber));

const countList = (counts) => Object.entries(counts).map(([name, count]) => `${name} ×${count}`).join(', ');

/** Open map text the way the app will, and describe the outcome in plain lines. */
export function describeMapFile(text) {
  const { map, report } = loadMap(text, mapCatalog);
  const summary = mapSummary(map);
  const saved = saveMap(map);
  const reopened = saveMap(loadMap(saved, mapCatalog).map);
  const lines = [
    { text: `Opened: ${summary.cols}×${summary.rows} squares, ${summary.objects.toLocaleString('en')} objects, `
      + `${summary.levels.length === 1 ? 'one level' : 'levels ' + summary.levels.map(levelLabel).join(', ')}.` },
  ];
  const droppedObjects = Object.keys(report.droppedObjects).length;
  const droppedTerrain = Object.keys(report.droppedTerrain).length;
  if (droppedObjects) lines.push({ bad: true, text: `Left out, unknown objects: ${countList(report.droppedObjects)}.` });
  if (droppedTerrain) lines.push({ bad: true, text: `Left out, unknown ground: ${countList(report.droppedTerrain)}.` });
  if (!droppedObjects && !droppedTerrain) lines.push({ text: 'Nothing was left out.' });
  if (report.resized) lines.push({ bad: true, text: 'The map size was outside 4 to 200 squares and was corrected.' });
  lines.push(withoutTm1Additions(saved) === text
    ? { text: 'Saving it gives back exactly the same file (plus the new id line).' }
    : { text: 'Saving it tidies the file: the map is the same, but the text is not identical.' });
  lines.push(reopened === saved
    ? { text: 'Opening the saved copy and saving again changes nothing.' }
    : { bad: true, text: 'Opening the saved copy and saving again changed it. This is a bug.' });
  return { ok: reopened === saved, lines };
}

function mapCheckSection() {
  const results = el('ul', { class: 'result', id: 'map-check-result' });

  async function check(file) {
    clear(results);
    let outcome;
    try {
      outcome = describeMapFile(await file.text());
    } catch (error) {
      const message = error instanceof MapFileError ? error.message : 'That file couldn’t be checked.';
      outcome = { ok: false, lines: [{ bad: true, text: message }] };
    }
    results.dataset.ok = outcome.ok ? 'yes' : 'no';
    results.append(el('li', { text: file.name + ':' }));
    for (const line of outcome.lines) results.append(el('li', { text: line.text, class: line.bad ? 'bad' : '' }));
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
  return el('section', { class: 'section' }, [el('h2', { text: 'Check a map file' }), drop]);
}

const main = mountShell({ title: 'Tabletop Map Editor', subtitle: `${APP_VERSION} · ${MILESTONE}` });
main.append(
  el('div', { class: 'card-row' }, PAGES.map(({ page, title, text }) =>
    el('a', { class: 'card', attrs: { href: pageHref(page) }, data: { page } }, [el('h2', { text: title }), el('p', { text })]))),
  el('p', { class: 'note', text: 'This is the rebuild in progress. The current app is unchanged and still the one to use for sessions.' }),
  mapCheckSection(),
);
bootPage('start');
