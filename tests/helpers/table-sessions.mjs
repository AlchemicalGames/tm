// Scripted DM-table sessions: the same mouse and keyboard input is played into the frozen v63 viewer (to record
// the answer key, tools/golden-v63.mjs table) and into the TM1 DM table (tests/e2e/table-parity.test.mjs).
// After every act the viewer's state (doors, lit rooms, found secrets, sprung traps, tokens, level, camera...)
// and what the page shows (messages, panels, toolbar) must be the same in both.
//
// The map is tests/fixtures/maps/table-test.json, made for these tests (rooms, doors, a secret door, a hidden object,
// chests, traps, a tent, a cave entrance, stairs to a cellar with fog); it is not one of the owner's maps.
// A step is [kind, ...arguments]; x and y are in grid squares:
//   ['seed', n]  ['key', 'Shift+ArrowDown']  ['ui', selector]  ['set', selector, value]  ['fill', selector, text]
//   ['click', x, y, { button, mods }]  ['dblclick', x, y]  ['move', x, y]  ['drag', [[x, y], ...], { button, steps }]  ['wheel', x, y, amount]
//   ['wait', ms]  ['open']  (open the test map, as the start card's Open does)
//   ['call', expression]  (TM0.5: run an expression with v63's names in scope, e.g. saving and loading a game)
//   ['loadgame']  (TM0.5: load tests/fixtures/games/table-test.game.json, a game saved by v63, as the start card's Load game does)
export const VIEWPORT = { width: 1600, height: 900 };
export const TABLE_MAP = 'tests/fixtures/maps/table-test.json';
export const TABLE_GAME = 'tests/fixtures/games/table-test.game.json';
const CELL = 60;

/** Added to the page before it loads: Math.random becomes a seeded generator, and every message shown is noted. */
export const TABLE_INIT = `(() => { let s = 1; window.__seed = (n) => { s = n | 0; };
  Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__toasts = []; try { localStorage.setItem('tm1:dmMarks', '0'); } catch {} // TM1.0.5: v63 started with markers off
  addEventListener('DOMContentLoaded', () => { const watch = () => { const t = document.getElementById('toast'); if (!t) return setTimeout(watch, 50);
    new MutationObserver(() => { if (t.textContent) window.__toasts.push(t.textContent); }).observe(t, { childList: true, characterData: true, subtree: true }); }; watch(); }); })();`;

/**
 * The viewer's state as one JSON text. It is evaluated with v63's names in scope: in v63 by its own eval hook,
 * in TM1 with the same names passed in (see tests/helpers/table-page.mjs).
 */
export const STATE_EXPR = `JSON.stringify({cur:state.cur,open:[...V.open].sort((a,b)=>a-b),manual:[...V.manual].sort((a,b)=>a-b),seen:[...V.seen].sort((a,b)=>a-b),
  found:[...V.found].sort((a,b)=>a-b),sprung:[...V.sprung].sort((a,b)=>a-b),entered:[...V.entered].sort((a,b)=>a-b),vis:V.vis?Array.from(V.vis):null,
  dark:V.dark,markers:V.markers,screens:V.screens,lockTv:V.lockTv,diag:V.diag,sticky:V.sticky,nR:RG?RG.nR:-1,outside:RG?[...RG.outside].sort((a,b)=>a-b):null,buildings:RG?RG.buildings.length:-1,
  fog:state.fogOn?[...fogRev].sort():null,grid:!!state.grid.show,gridLook:[gridLook.opacity,gridLook.width],zoom:+zoom.toFixed(5),panX:+panX.toFixed(2),panY:+panY.toFixed(2),
  tokens:V.tokens.map(t=>{const o={...t};delete o.id;delete o.pid;return o}),tpls:V.tpls.map(t=>[t.sh,t.ft,t.x,t.y,t.dmg,t.nm]),ruler:RULER?(RULER.pts||[]).length:null,
  tool:vTool||null,lvs:Object.keys(V.lvs||{}).sort(),name:V.name,party:PARTY.members.map(m=>[m.nm,m.col,m.sz]),
  cb:{on:CB.on,started:CB.started,round:CB.round,pos:CB.pos,ord:CB.ord.map(e=>[(tokById(e.id)||{}).nm,e.init]),wait:CB.wait.map(e=>[(tokById(e.id)||{}).nm,e.init]),need:[...CB.need.keys()].map(id=>(tokById(id)||{}).nm)},
  gore:V.gore?[(V.gore.s||[]).length,(V.gore.f||[]).length]:null,scars:(V.scars||[]).length})`;

/** What the page shows (runs in the page). */
// TM1.0.5: TM1 has no red banner for T (dmPill): the T button being on stands for it
export function readPage() {
  const q = (s) => document.querySelector(s);
  const shown = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none';
  const toasts = window.__toasts.splice(0);
  // TM1.25.3 (on purpose): Controls is Settings' last tab; Settings open on it stands for v63's Controls card
  const ctl = shown(q('#gridPanel')) && shown(q('#gridPanel [data-gs="help"]'));
  return {
    toasts,
    panels: [...document.querySelectorAll('.vpanel')].filter(shown).map((e) => e.id),
    start: shown(q('#startCard')), help: shown(q('#helpCard')) || ctl, grid: shown(q('#gridPanel')) && !ctl, sound: shown(q('#sndPanel')),
    mapName: q('#mapName').textContent, tokMenu: shown(q('#tokMenu')) ? q('#tokMenu').textContent.slice(0, 200) : null,
    dmPill: q('#dmPill') ? shown(q('#dmPill')) : !!q('#trapBtn.on'), toolPill: shown(q('#toolPill')) ? q('#toolPill').textContent : '',
    on: [...document.querySelectorAll('#bar .on')].map((e) => e.id).filter((id) => id !== 'roofBtn' && id !== 'helpBtn' && id !== 'screenMenuBtn' && !(ctl && id === 'gridSetBtn')).sort(), // TM1.25.1: v63 had no Roofs switch (it went with Dark rooms); TM1.25.2: Controls is lit while open; TM1.25.3: Screen settings (TM1 only) is lit with the Players' screen
    tokPanel: shown(q('#tokPanel')) ? q('#tokPanel').textContent.slice(0, 400) : null,
    tvStat: q('#tvStat').textContent,
  };
}

const CALM = [['set', '#animChk', false], ['set', '#wlChk', false], ['set', '#windChk', false], ['set', '#wxChk', false]];

export const SESSIONS = [
  { name: 'rooms and doors', acts: [
    ['open the map (animations off, as the other sessions)', [...CALM, ['open']]],
    ['open the inner door', [['click', 9, 7.5]]],
    ['open the window', [['click', 11.5, 3]]],
    ['open the chest', [['click', 12.5, 4.5]]],
    ['right-click a room joined by an open door', [['click', 11.5, 6.5, { button: 'right' }]]],
    ['close the door, then hide the room', [['click', 9, 7.5], ['click', 11.5, 6.5, { button: 'right' }]]],
    ['right-click it again to light it', [['click', 11.5, 6.5, { button: 'right' }]]],
    ['darkness off and on', [['key', 'd'], ['key', 'd']]],
    ['find the secret door, then open it', [['seed', 3], ['click', 14, 5.5], ['click', 14, 5.5]]],
    ['find the hidden barrel', [['seed', 4], ['click', 8.4, 4.4]]],
    ['hover the front door', [['move', 6.5, 11]]],
    ['R once', [['key', 'r']]],
    ['R twice resets', [['key', 'r']]],
  ] },
  { name: 'traps', acts: [
    ['open', [...CALM, ['open']]],
    ['T shows the triggers', [['key', 't']]],
    ['spring a trap', [['seed', 11], ['click', 18.5, 16.5], ['wait', 3200]]],
    ['spring the other', [['seed', 12], ['click', 21.5, 17.5], ['wait', 3200]]],
    ['re-arm the first', [['click', 18.5, 16.5]]],
    ['T hides them', [['key', 't']]],
    ['R R', [['key', 'r'], ['key', 'r']]],
  ] },
  { name: 'tent, trunk and cave', acts: [
    ['open', [...CALM, ['open']]],
    ['open the tent curtain', [['click', 24.5, 6.5]]],
    ['open the trunk', [['click', 22.5, 8.5]]],
    ['enter the cave', [['click', 24, 18.5]]],
    ['open the chest in the cave', [['click', 30.5, 18.5]]],
    ['undo the cave entrance', [['click', 24, 18.5]]],
    ['close the curtain', [['click', 24.5, 6.5]]],
  ] },
  { name: 'levels', acts: [
    ['open', [...CALM, ['open']]],
    ['open the front door and the inner door', [['click', 6.5, 11], ['click', 9, 7.5]]],
    ['take the stairs down', [['click', 12.5, 9.5], ['wait', 500]]],
    ['open the iron door', [['click', 17, 8.5]]],
    ['reveal fog by clicking', [['click', 19.5, 8.5]]],
    ['PageUp back to the surface: its doors are as they were', [['key', 'PageUp'], ['wait', 500]]],
    ['PageDown: the iron door is still open', [['key', 'PageDown'], ['wait', 500]]],
    ['stairs up', [['click', 12.5, 9.5], ['wait', 500]]],
    ['PageUp at the top level', [['key', 'PageUp']]],
  ] },
  { name: 'camera and grid', acts: [
    ['open', [...CALM, ['open']]],
    ['arrow keys move one square', [['key', 'ArrowRight'], ['key', 'ArrowUp']]],
    ['Shift moves five', [['key', 'Shift+ArrowDown'], ['wait', 300]]],
    ['zoom in and out', [['key', '+'], ['key', '+'], ['key', '-'], ['wait', 1200]]], // the zoom glides to its end: a busy computer needs longer than 400 ms
    ['wheel zoom', [['wheel', 20, 12, -300], ['wait', 500]]],
    ['drag to pan', [['drag', [[20, 12], [18, 10], [16.2, 9.3]]], ['wait', 400]]],
    ['fit', [['key', '0']]],
    ['grid off and on', [['key', 'g'], ['key', 'g']]],
    ['grid darker', [['key', ']'], ['key', ']']]],
    ['grid lighter', [['key', '[']]],
    ['help', [['key', 'h']]],
    ['help closes', [['key', 'Escape']]],
    ['grid panel: width', [['ui', '#gridSetBtn'], ['set', '#gWidth', '3']]],
    ['grid panel: reset, close', [['ui', '#gReset'], ['ui', '#gridSetBtn']]],
  ] },
  { name: 'tokens', acts: [
    ['open', [...CALM, ['open']]],
    ['tokens panel', [['ui', '#tokBtn']]],
    ['add two party members', [['fill', '#tokPanel input[placeholder^="New member"]', 'Aria'], ['key', 'Enter'],
      ['fill', '#tokPanel input[placeholder^="New member"]', 'Bran'], ['ui', '#tokPanel .row button.sm:text("Add")']]],
    ['place the whole party', [['seed', 21], ['ui', '#tokPanel button:text("Place whole party")'], ['click', 6.5, 7.5]]],
    ['place two goblins', [['seed', 22], ['fill', '#tokPanel input[aria-label="Name"]', 'Goblin'], ['fill', '#tokPanel input[aria-label="How many"]', '2'],
      ['ui', '#tokPanel button:text("Place on map")'], ['click', 20.5, 9.5]]],
    ['close the panel', [['key', 'Escape']]],
    ['drag a party token', [['drag', [[6.5, 6.5], [7, 8], [7.5, 9.5]], { steps: 6 }]]],
    ['token menu on a goblin (double-click)', [['dblclick', 20.5, 9.5]]],
    ['menu closes', [['key', 'Escape']]],
    ['ruler', [['key', 'm'], ['drag', [[2.5, 16.5], [7.5, 19.5]], { steps: 8 }]]],
    ['ruler off', [['key', 'Escape'], ['key', 'Escape']]],
    ['diagonals 5/10/5', [['ui', '#gridSetBtn'], ['set', '#diagSel', 'alt'], ['ui', '#gridSetBtn'], ['key', 'm'], ['drag', [[2.5, 16.5], [7.5, 19.5]], { steps: 8 }]]],
    ['tool off', [['key', 'Escape'], ['key', 'Escape']]],
  ] },
  { name: 'panels and tools', acts: [
    ['open', [...CALM, ['open']]],
    ['players’ screen panel', [['ui', '#tvBtn']]],
    ['two screens', [['set', '#scrTwo', true]]],
    ['mirror', [['set', '#scrOne', true]]],
    ['lock the TV view', [['set', '#lockChk', true]]],
    ['unlock, close', [['set', '#lockChk', false], ['key', 'Escape']]],
    // TM1.0.4 (on purpose): Sound is a tab of Settings now (the old sound button is still there, out of sight)
    ['sound panel', [['ui', '#gridSetBtn'], ['ui', '#gridPanel [data-gt="snd"]']]],
    ['sound panel closes', [['key', 'Escape']]],
    ['options: rooms stay lit off, door icons off and on, quality', [['ui', '#gridSetBtn'], ['set', '#stickyChk', false], ['set', '#dtagChk', false],
      ['set', '#dtagChk', true], ['set', '#rqSel', '.5'], ['set', '#rqSel', 'auto'], ['ui', '#gridSetBtn']]],
    ['spell area: cast a fireball', [['seed', 31], ['key', 'a'], ['click', 16.5, 6.5], ['wait', 1500]]],
    ['tool off', [['key', 'Escape']]],
    ['ping', [['key', 'p'], ['click', 20.5, 12.5], ['key', 'Escape']]],
    ['sounds off and on', [['key', 's'], ['key', 's']]],
  ] },
  // TM0.5: the game layer (moved with the viewer in TM0.4) checked against v63
  { name: 'combat, hit points and blood', acts: [
    ['open', [...CALM, ['open']]],
    ['a party member in the yard', [['ui', '#tokBtn'], ['fill', '#tokPanel input[placeholder^="New member"]', 'Aria'], ['key', 'Enter'],
      ['seed', 41], ['ui', '#tokPanel button:text("Place whole party")']]],
    ['two goblins with 7 HP', [['seed', 42], ['fill', '#tokPanel input[aria-label="Name"]', 'Goblin'], ['fill', '#tokPanel input[aria-label="How many"]', '2'],
      ['fill', '#tokPanel input[aria-label="Max HP"]', '7'], ['ui', '#tokPanel button:text("Place on map")'], ['click', 11.5, 16.5]]],
    // the button's own function, with the seed set in the same step (monsters roll their initiative at random; a frame
    // drawn between a separate seed step and the click could take a number first)
    ['start combat', [['call', 'window.__seed(43); cbStart()']]],
    ['the table player types their roll', [['seed', 44], ['fill', 'input[aria-label="Initiative for Aria"]', '14'], ['key', 'Enter']]],
    ['end turn', [['ui', '#cbBar .cbBtn']]],
    ['end turn again', [['ui', '#cbBar .cbBtn']]],
    ['close the panel', [['key', 'Escape']]],
    ['5 damage leaves blood', [['seed', 45], ['dblclick', 11.5, 16.5], ['fill', '#tokMenu input[aria-label="Damage (or +heal)"]', '5'], ['key', 'Enter']]],
    ['10 more: dead', [['seed', 46], ['ui', '#tokMenu button:text("\u221210")']]],
    ['menu closes', [['key', 'Escape']]],
    ['open the front door, drag the party token out round the wall (routed path)', [['click', 6.5, 11], ['seed', 47],
      ['drag', [[6.5, 6.5], [7.5, 9], [8.5, 13.5]], { steps: 6 }]]],
    ['save the game and load it back: combat goes on', [['call', "gameLoad(JSON.stringify(gameSnap('t')),'t.game.json')"], ['wait', 600]]],
    // TM1.0.4 (on purpose): End combat is the toolbar's swords button now (the panel's row is still there, out of sight)
    ['end combat', [['ui', '#tokBtn'], ['ui', '#cbBtn'], ['wait', 50], ['key', 'Escape']]], // TM1.0.8.1: the Game menu closes first
  ] },
  { name: 'a game saved by v63', acts: [
    ['open', [...CALM, ['open']]],
    ['load the game', [['loadgame'], ['wait', 600]]],
    ['the dead goblin keeps its hit points', [['dblclick', 11.5, 16.5]]],
    ['menu closes', [['key', 'Escape']]],
    ['end turn: combat goes on from the save', [['ui', '#cbBar .cbBtn']]],
  ] },
];

/**
 * Play a session. `app` gives: open() (open the test map), state() (STATE_EXPR's result), camera(), settled().
 * Returns [{ act, state, page }] after each act.
 */
// TM1.0.5 (on purpose): the Creatures panel has a Party | Monsters & NPCs switch and a "Place 2 goblins" button. In TM1
// the panel's acts first open the half of the panel that holds what they act on (v63 shows both halves at once).
const PANEL_ALIAS = { '#tokPanel button:text("Place on map")': '#ctPlace' };
async function panelSel(page, a) {
  if (!a.startsWith('#tokPanel')) return a;
  const tm1 = await page.locator('#tokPanel').count() && await page.waitForFunction(() => {
    const P = document.getElementById('tokPanel');
    return !P || P.hidden || P.childElementCount > 0;
  }).then(() => page.locator('#tokPanel .ctParty').count()); // TM1.25.2: .ctHd went (the title is the shell's)
  if (!tm1) return a;
  const sel = PANEL_ALIAS[a] || a;
  // TM1.17.0: the halves are Game → Load Party and Game → Add Creatures
  for (const id of ['partyBtn', 'tokBtn']) {
    if (await page.locator(sel).first().isVisible()) break;
    await page.evaluate((x) => document.getElementById(x).click(), id);
  }
  return sel;
}

export async function playSession(page, session, app) {
  let camera = await app.camera();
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
    else if (kind === 'ui') {
      // TM1.0.8.1: the DM bar's buttons sit in menus on TM1 (v63's bar has none): open the menu first
      const sel = await panelSel(page, a);
      // a menu item clicked just before closes its menu a moment later (setTimeout 0): let that happen first
      await page.evaluate(async (q) => {
        await new Promise((r) => setTimeout(r, 30));
        let e;
        try {
          e = document.querySelector(q);
        } catch {
          return; // a Playwright-only selector (:text…): never a bar button
        }
        const m = e && e.closest('.bmenu');
        if (m && m.hidden) m.parentElement.querySelector(':scope>button').click();
      }, sel);
      // TM1.25.3: Settings and Controls left the Screen menu; their old buttons stay out of sight (the gear and H open them)
      if (await page.evaluate((q) => { let e; try { e = document.querySelector(q); } catch { return false; } return !!(e && e.closest('#screenMenu') && !e.getClientRects().length); }, sel)) await page.evaluate((q) => { const e = document.querySelector(q); e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); e.click(); }, sel);
      else await page.click(sel);
    }
    else if (kind === 'fill') await page.fill(await panelSel(page, a), b);
    else if (kind === 'wait') await page.waitForTimeout(a);
    else if (kind === 'call') await app.call(a);
    else if (kind === 'loadgame') {
      const { readFile } = await import('node:fs/promises');
      const text = await readFile(new URL('../../' + TABLE_GAME, import.meta.url), 'utf8');
      await app.call(`gameLoad(${JSON.stringify(text)},'table-test.game.json')`);
      await app.settled();
      camera = await app.camera();
    }
    else if (kind === 'open') {
      await app.open();
      await app.settled();
      camera = await app.camera();
    } else if (kind === 'set') {
      await page.evaluate(([selector, value]) => {
        const element = document.querySelector(selector);
        if (element.type === 'checkbox' || element.type === 'radio') {
          if (element.checked !== value) element.click();
        } else {
          element.value = value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, [a, b]);
    } else if (kind === 'move') await page.mouse.move(...at(a, b));
    else if (kind === 'dblclick') await page.mouse.dblclick(...at(a, b));
    else if (kind === 'click') {
      const options = c || {};
      await held(options, async () => {
        await page.mouse.move(...at(a, b));
        await page.mouse.down({ button: options.button || 'left' });
        await page.mouse.up({ button: options.button || 'left' });
      });
    } else if (kind === 'drag') {
      const options = b || {};
      await held(options, async () => {
        await page.mouse.move(...at(...a[0]));
        await page.mouse.down({ button: options.button || 'left' });
        for (const point of a.slice(1)) await page.mouse.move(...at(...point), { steps: options.steps || 3 });
        await page.mouse.up({ button: options.button || 'left' });
      });
    } else if (kind === 'wheel') {
      await page.mouse.move(...at(a, b));
      await page.mouse.wheel(0, c);
    } else throw new Error('Unknown step: ' + kind);
  }
  const results = [];
  for (const [act, steps] of session.acts) {
    for (const step of steps) await play(step);
    await app.settled();
    results.push({ act, state: JSON.parse(await app.state()), page: await page.evaluate(readPage) });
  }
  return results;
}
