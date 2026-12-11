// Scripted editing sessions: the same mouse and keyboard input is played into the frozen v63 editor (to
// record the answer key, tools/golden-v63.mjs) and into the TM1 editor (tests/e2e/editor-parity.test.mjs).
// After every act the map file and what the page shows must be the same in both.
//
// A step is [kind, ...arguments]:
//   ['seed', n]                          restart the page's random numbers (stamp variants, scatter, offsets)
//   ['key', 'Control+z']                 press a key
//   ['pick', rail, tile]                 click a tool on the rail, then a tile in its library (CSS selectors)
//   ['ui', selector]                     click something on the page
//   ['set', selector, value]             set a select, slider, number box or tick box
//   ['click', x, y, { button, mods }]    click the map; x and y are in grid squares
//   ['dblclick', x, y]
//   ['move', x, y]
//   ['drag', [[x, y], ...], { button, mods }]
//   ['wheel', x, y, amount]
//   ['type', text]
//   ['levelName', text]                  type a name into the level dialog's name box
//   ['settle']                           wait until the page has finished reacting
import { createHash } from 'node:crypto';
import { canonicalMapText } from './canonical.mjs';

export const VIEWPORT = { width: 1600, height: 900 };
const CELL = 60;

/** Added to the page before it loads: Math.random becomes a seeded generator that a session can restart. */
export const SEEDED_RANDOM = `(() => { let s = 1; window.__seed = (n) => { s = n | 0; };
  Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

const rail = (attribute) => `#tools button[${attribute}]`;
const stamp = (set, key) => ['pick', rail(`data-set="${set}"`), `#stampLib .tile[data-key="${key}"] > button`];
const ground = (key) => ['pick', rail('data-tool="paint"'), `#terrainLib button[data-t="${key}"]`];
const undo = (times) => Array.from({ length: times }, () => ['key', 'Control+z']);
const redo = (times) => Array.from({ length: times }, () => ['key', 'Control+y']);

export const SESSIONS = [
  { name: 'build', acts: [
    ['place barrels: snap, turn, next variant, Alt places freely', [['seed', 11], stamp('made', 'barrel'), ['click', 5.5, 5.5], ['click', 6.5, 5.5],
      ['key', 'r'], ['click', 7.5, 5.5], ['key', 'x'], ['click', 8.4, 6.3, { mods: ['Alt'] }]]],
    ['place pines: random turn and natural offset', [stamp('nature', 'pine'), ['click', 12.3, 2.2], ['click', 13.6, 3.1], ['click', 20.5, 15.5]]],
    ['shelves snap to walls', [stamp('made', 'bookshelf'), ['click', 20.5, 4.6], ['click', 26.6, 9.5]]],
    ['a second Party start moves the first', [stamp('rule', 'partystart'), ['click', 3.5, 7.5]]],
    ['trap trigger and cave entrance', [['pick', rail('data-set="trap"'), '#stampLib .tile[data-fav="trap#2"] > button'], ['click', 22.5, 10.5],
      stamp('rule', 'caveentry'), ['key', 'x'], ['key', 'x'], ['click', 10.2, 4.1]]],
    ['walls: line, 45 degrees, room, right-drag removes', [['seed', 21], ['key', 'w'], ['drag', [[2, 12], [6, 12]]], ['drag', [[6, 12], [9, 15]]],
      ['ui', '#opts [data-wmode="room"]'], ['drag', [[2, 14], [5, 17]]], ['ui', '#opts [data-wmode="line"]'], ['drag', [[3, 12], [5, 12]], { button: 'right' }]]],
    ['doors and windows', [['pick', rail('data-tool="wall"'), '#doorLib .tile[data-key="door"] > button'], ['click', 3.5, 14],
      ['pick', rail('data-tool="wall"'), '#wallLib .tile[data-key="windowwall"] > button'], ['drag', [[2, 15], [2, 16]]], ['drag', [[5, 15], [5, 16]]]]],
    ['paint water', [['seed', 31], ground('water'), ['drag', [[10.5, 10.5], [13.5, 11.5], [14.5, 14.5]]]]],
    ['small brush, right-drag erases', [['ui', '#opts [data-bs="1"]'], ground('cobble'), ['drag', [[1.5, 5.5], [8.5, 5.5]]], ['drag', [[4.5, 5.5], [6.5, 5.5]], { button: 'right' }]]],
    ['fill stops at walls', [['key', 'k'], ['pick', '#curPrev', '#terrainLib button[data-t="wood"]'], ['click', 20.5, 7.5], ['click', 29.5, 1.5, { button: 'right' }]]],
    ['raise and lower ground', [['key', 'c'], ['set', '#elevLevel', '2'], ['ui', '#opts [data-bs="3"]'], ['drag', [[12.5, 14.5], [16.5, 16.5]]], ['key', 'Shift+C'],
      ['drag', [[1.5, 1.5], [4.5, 2.5]]], ['drag', [[7.5, 3.5], [7.5, 3.6]], { button: 'right' }]]],
    ['erase tool', [['key', 'e'], ['drag', [[11.5, 11.5], [12.5, 12.5]]]]],
    ['scatter brush', [['seed', 41], ['key', 'u'], ['drag', [[28.5, 13.5], [30.5, 16.5]]], ['set', '#scatSize', '3'], ['set', '#scatDens', '2'],
      ['drag', [[1.5, 15.5], [4.5, 16.5]]], ['drag', [[29.5, 15.5], [30.5, 16.5]], { button: 'right' }]]],
    ['fog: reveal, flood a room, hide', [['key', 'f'], ['drag', [[3.5, 3.5], [8.5, 4.5]]], ['click', 22.5, 8.5, { mods: ['Shift'] }], ['drag', [[4.5, 3.5], [5.5, 3.5]], { button: 'right' }]]],
    ['fog: reveal all, hide all, off', [['ui', '#fogAll'], ['ui', '#fogNone'], ['set', '#fogChk', false]]],
    ['undo six steps', undo(6)],
    ['undo everything', undo(40)],
    ['redo everything', redo(60)],
  ] },
  { name: 'select', acts: [
    ['select a chest: turn, variant, bigger, flip', [['seed', 51], ['key', 'v'], ['click', 25.5, 7.5], ['key', 'r'], ['key', 'x'], ['key', ']'], ['key', ']'], ['key', 'Shift+F']]],
    ['drag it, duplicate, delete', [['drag', [[25.5, 7.5], [23.3, 11.2]]], ['key', 'Control+d'], ['key', 'Delete']]],
    ['card sliders, to back and front', [['click', 22, 8.5], ['set', '#selRot', '45'], ['set', '#selScale', '1.5'], ['ui', '#toBack'], ['ui', '#toFront']]],
    ['turn with the round handle', [['key', 'Escape'], ['click', 19.5, 9.5], ['drag', [[19.5, 8.45], [20.6, 9.5]]]]],
    ['box select, copy, paste, turn the group', [['drag', [[28.2, 13.2], [31.5, 17.5]], { mods: ['Shift'] }], ['key', 'Control+c'], ['move', 8.5, 9.5], ['key', 'Control+v'], ['key', 'r']]],
    ['Shift+click two objects, move both, delete', [['key', 'Escape'], ['click', 9.5, 13.5], ['click', 9.5, 15, { mods: ['Shift'] }], ['drag', [[9.5, 13.5], [11.5, 12.5]]], ['key', 'Delete']]],
    ['Alt+drag copies', [['drag', [[13.5, 10.5], [15.5, 12.5]], { mods: ['Alt'] }]]],
    ['select all, then Escape', [['key', 'Control+a'], ['key', 'Escape']]],
    ['area box: copy everything', [['drag', [[20.2, 5.2], [23.8, 9.8]]], ['ui', '#areaBar [data-area="copAll"]'], ['move', 5.5, 14.5], ['click', 5.5, 14.5]]],
    ['area box: move objects', [['drag', [[-0.3, -0.3], [4.5, 4.5]]], ['ui', '#areaBar [data-area="movObj"]'], ['move', 12.5, 7.5], ['click', 12.5, 7.5]]],
    ['area box: move everything, cancelled with Escape', [['drag', [[-0.2, 9.2], [4.8, 12.8]]], ['ui', '#areaBar [data-area="movAll"]'], ['move', 26.5, 15.5], ['key', 'Escape']]],
    ['area box: copy objects twice with Shift+click', [['drag', [[-0.2, 5.2], [3.8, 8.8]]], ['ui', '#areaBar [data-area="copObj"]'], ['move', 14.5, 15.5],
      ['click', 14.5, 15.5, { mods: ['Shift'] }], ['click', 18.5, 15.5], ['key', 'Escape']]],
    ['area box: delete everything', [['drag', [[-0.2, 9.2], [4.8, 12.8]]], ['ui', '#areaBar [data-area="delAll"]']]],
    ['area box: Delete key removes objects', [['drag', [[17.3, 5.3], [19.7, 7.7]]], ['key', 'Delete']]],
    ['right-click menu: duplicate', [['click', 22, 8.5, { button: 'right' }], ['ui', '#ctxMenu button:nth-of-type(2)']]],
    ['undo four steps', undo(4)],
    ['redo two steps', redo(2)],
    ['undo everything', undo(40)],
    ['redo everything', redo(60)],
  ] },
  { name: 'levels', acts: [
    ['add a level below', [['seed', 61], ['ui', '#lvDown']]],
    ['dig a cave and place stairs up', [ground('cave'), ['drag', [[10.5, 8.5], [20.5, 9.5]]], stamp('inter', 'stairsup'), ['click', 11.5, 8.5]]],
    ['select the stairs', [['key', 'v'], ['click', 11.5, 8.5]]],
    ['link the stairs to the surface', [['set', '#selTo', '0']]],
    ['go up through the stairs', [['ui', '#selGo']]],
    ['Page Down, Page Up, add a level above', [['key', 'PageDown'], ['key', 'PageUp'], ['ui', '#lvUp']]],
    ['upper floor: room, floor, ladder linked two levels down', [['key', 'w'], ['ui', '#opts [data-wmode="room"]'], ['drag', [[16, 4], [27, 13]]], ['ui', '#opts [data-wmode="line"]'],
      ['key', 'k'], ['pick', '#curPrev', '#terrainLib button[data-t="wood"]'], ['click', 20.5, 7.5], stamp('inter', 'ladder'), ['click', 17.5, 5.5],
      ['key', 'v'], ['click', 17.5, 5.5], ['set', '#selTo2', '-1']]],
    ['secret ladder; double-click travels down', [['set', '#selSecret', true], ['dblclick', 17.5, 5.7]]],
    ['back to the top level', [['key', 'PageUp'], ['key', 'PageUp']]],
    ['rename the level', [['ui', '#lvList .lvb.on'], ['levelName', 'Attic'], ['ui', '#modalCard .btnrow button:last-child']]],
    ['delete the top level', [['ui', '#lvList .lvb.on'], ['ui', '#modalCard button.danger'], ['ui', '#modalCard button.danger']]],
    ...Array.from({ length: 6 }, (unused, index) => [`undo ${index + 1}`, undo(1)]),
    ['redo everything', redo(10)],
    ['a new map removes the other levels', [['ui', '#newBtn'], ['ui', '[data-new="blank"]']]],
    ['undo brings the levels back', undo(1)],
    ['a Party start placed on another level takes it off the surface', [['key', 'PageDown'], ['key', 'PageDown'], stamp('rule', 'partystart'), ['click', 12.5, 9.5]]],
    ['undo puts it back', undo(1)],
  ] },
  { name: 'settings', acts: [
    ['open Map settings', [['seed', 91], ['ui', '#mapBtn']]],
    ...[['#bgSel', 'dirt'], ['#seasonSel', 'autumn'], ['#edWindSel', '2'], ['#edWxSel', '0'], ['#edgeSel', '0'], ['#shoreChk', false], ['#paperSel', 'old'],
      ['#grainChk', false], ['#moodSel', 'night'], ['#moodStr', '0.6'], ['#gridShow', false], ['#gridStyle', 'dots'], ['#gridShow', true], ['#roofChk', false]]
      .map(([selector, value]) => [`set ${selector} to ${value}`, [['set', selector, value]]]),
    ['resize bigger from the middle', [['set', '#cols', '40'], ['set', '#rows', '22'], ['ui', '#applySize']]],
    ['resize smaller from the top-left corner', [['ui', '#anchor button:first-child'], ['set', '#sizePreset', '20x20'], ['ui', '#applySize']]],
    ['undo both resizes', undo(2)],
    ['undo every setting', undo(20)],
    ['redo everything', redo(30)],
  ] },
  { name: 'view', acts: [
    ['tile view', [['seed', 71], ['key', 't']]],
    ['tile view off, grid off, roofs off', [['key', 't'], ['key', 'g'], ['key', 'Shift+H']]],
    ['player view', [['key', 'g'], ['key', 'Shift+H'], ['key', 'p']]],
    ['zoom in', [['key', 'Escape'], ['settle'], ['key', '+'], ['key', '+'], ['wheel', 10, 10, -300]]],
    ['pan with the middle button', [['drag', [[10, 10], [14, 12]], { button: 'middle' }]]],
    ['fit, then pick up a stamp with I', [['key', '0'], ['settle'], ['move', 22.5, 8.5], ['key', 'i']]],
    ['place it, then pick up ground with I', [['click', 2.5, 2.5], ['move', 6.5, 8.5], ['key', 'i']]],
    ['help', [['key', '?']]],
    ['export dialog', [['key', 'Escape'], ['ui', '#exportTop']]],
    ['search with a typo', [['key', 'Escape'], ['key', '/'], ['type', 'lihgt']]],
    ['Enter takes the first match', [['key', 'Enter']]],
    ['star a stamp and list the starred', [['pick', rail('data-set="made"'), '#stampLib .tile[data-key="table"] .star'], ['ui', '#catChips button[data-cat="★"]']]],
    ['recent stamps', [['ui', '#catChips button[data-cat="Recent"]']]],
    ['new underground map, 16×9', [['seed', 81], ['key', 'v'], ['ui', '#newBtn'], ['set', '#newSize', '16x9'], ['ui', '[data-new="under"]']]],
    ['new outdoor map', [['ui', '#newBtn'], ['ui', '[data-new="outdoor"]']]],
    ['empty-map prompt: draw walls', [['ui', '#emptyState [data-es="wall"]']]],
    ['undo both new maps', undo(2)],
  ] },
];

/** What the page shows, apart from the map picture. Runs in the page; the same for both apps. */
export function readUi() {
  const $ = (id) => document.getElementById(id);
  const visible = (element) => !!element && !element.hidden && element.offsetParent !== null;
  const options = (id) => [...$(id).options].map((option) => option.textContent).join('|') + '>' + $(id).value;
  const tilesShown = () => { // how many library tiles are showing, and a fingerprint of which ones, in order
    // TM1.18.1: stamps TM1 added after v63 (src/stamps/art/graveyard.js TM1_STAMPS) are left out; v63 has none of them
    const tm1Only = new Set(['chesttomb', 'gravecross', 'gravemound', 'crypthouse', 'ossuary', 'bonepile']);
    const keys = [...document.querySelectorAll('#fly .tile')].filter(visible).map((tile) => tile.dataset.fav || tile.dataset.key || tile.querySelector('button').dataset.t)
      .filter((key) => !tm1Only.has(String(key).split('#')[0]));
    let hash = 7;
    for (const character of keys.join(' ')) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
    return keys.length + ':' + hash + ':' + keys.slice(0, 3).join(' ');
  };
  return {
    count: $('countLbl').textContent,
    hint: $('hint').textContent,
    zoom: $('zoomLbl').textContent,
    selected: visible($('selPanel')) ? $('selName').textContent : null,
    cardRows: ['selOne', 'varRow', 'lnkRow', 'lnkRow2', 'secRow', 'nameRow', 'lrRow', 'trapPrev'].filter((id) => visible($(id))),
    card: visible($('selOne')) ? [$('selRot').value, $('selScale').value, $('varV').textContent, $('selSecret').checked] : null,
    leadsUp: visible($('lnkRow')) ? options('selTo') : '',
    leadsDown: visible($('lnkRow2')) ? options('selTo2') : '',
    levels: [...document.querySelectorAll('#lvList .lvb')].map((button) => button.textContent + (button.classList.contains('on') ? '*' : '')),
    tool: [...document.querySelectorAll('#tools button.on')].map((button) => button.getAttribute('aria-label')),
    options: [...document.querySelectorAll('#opts .og')].filter((group) => !group.hidden).map((group) => group.dataset.tools),
    optionsOn: [...document.querySelectorAll('#opts button.on')].map((button) => button.textContent),
    undo: !$('undoBtn').disabled,
    redo: !$('redoBtn').disabled,
    toast: $('toast').textContent,
    area: visible($('areaBar')) ? $('areaInfo').textContent + '/' + $('areaTip').textContent : null,
    emptyPrompt: visible($('emptyState')),
    mapSettings: visible($('mapPanel')),
    dialogs: [...document.querySelectorAll('.dlg')].filter((dialog) => !dialog.hidden).map((dialog) => dialog.id),
    menu: visible($('ctxMenu')) ? [...$('ctxMenu').querySelectorAll('button')].map((button) => button.textContent) : null,
    playerView: document.body.classList.contains('player'),
    toggles: ['tileBtn', 'gridBtn', 'roofBtn'].map((id) => $(id).classList.contains('on')),
    settings: ['cols', 'rows', 'bgSel', 'seasonSel', 'edWindSel', 'edWxSel', 'edgeSel', 'paperSel', 'moodSel', 'moodStr', 'gridStyle', 'expRes'].map((id) => $(id).value),
    ticks: ['shoreChk', 'grainChk', 'paperChk', 'coffeeChk', 'gridShow', 'roofChk', 'fogChk', 'snapChk'].map((id) => $(id).checked),
    exportInfo: $('expInfo').textContent,
    libraryTiles: tilesShown(),
    libraryHeads: [...document.querySelectorAll('#fly .cat')].filter(visible).map((head) => head.textContent),
    recent: [...document.querySelectorAll('#recentRow button')].map((button) => button.title),
    brush: $('curPrev').title,
    search: $('stampSearch').value,
  };
}

export const mapHash = (mapText) => createHash('sha256').update(canonicalMapText(mapText)).digest('hex').slice(0, 20);

/**
 * Play one session into a page and return what every act left behind: [{ act, map, ui }].
 *   app.mapText()   the map as file text
 *   app.camera()    { left, top, zoom, panX, panY } of the map canvas
 *   app.settled()   resolves when the page has finished reacting
 */
export async function playSession(page, session, app) {
  const camera = await app.camera();
  const at = (x, y) => [camera.left + camera.panX + x * CELL * camera.zoom, camera.top + camera.panY + y * CELL * camera.zoom];
  const held = async (options, action) => {
    for (const key of options.mods || []) await page.keyboard.down(key);
    await action();
    for (const key of options.mods || []) await page.keyboard.up(key);
  };
  async function play(step) {
    const [kind, a, b, c] = step;
    if (kind === 'seed') await page.evaluate((seed) => window.__seed(seed), a);
    else if (kind === 'key') await page.keyboard.press(a);
    else if (kind === 'type') await page.keyboard.type(a);
    else if (kind === 'ui') await page.click(a);
    else if (kind === 'pick') {
      await page.click(a);
      await page.click(b);
    } else if (kind === 'set') {
      await page.evaluate(([selector, value]) => {
        const element = document.querySelector(selector);
        if (element.type === 'checkbox') {
          if (element.checked !== value) element.click();
        } else {
          element.value = value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [a, b]);
    } else if (kind === 'move') await page.mouse.move(...at(a, b));
    else if (kind === 'click') {
      const options = c || {};
      await held(options, async () => {
        await page.mouse.move(...at(a, b));
        await page.mouse.down({ button: options.button || 'left' });
        await page.mouse.up({ button: options.button || 'left' });
      });
    } else if (kind === 'dblclick') await page.mouse.dblclick(...at(a, b));
    else if (kind === 'drag') {
      const options = b || {};
      await held(options, async () => {
        await page.mouse.move(...at(...a[0]));
        await page.mouse.down({ button: options.button || 'left' });
        for (const point of a.slice(1)) await page.mouse.move(...at(...point), { steps: 3 });
        await page.mouse.up({ button: options.button || 'left' });
      });
    } else if (kind === 'wheel') {
      await page.mouse.move(...at(a, b));
      await page.mouse.wheel(0, c);
    } else if (kind === 'levelName') {
      await page.evaluate((name) => {
        const box = document.getElementById('lvNameIn');
        box.value = name;
        box.onchange();
      }, a);
    }
    else if (kind === 'settle') await app.settled();
    else throw new Error('Unknown step: ' + kind);
  }
  const results = [];
  for (const [act, steps] of session.acts) {
    for (const step of steps) await play(step);
    await app.settled();
    results.push({ act, map: mapHash(await app.mapText()), ui: await page.evaluate(readUi) });
  }
  return results;
}
