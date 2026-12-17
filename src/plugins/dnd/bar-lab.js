// @ts-check
// the Lab's table (apps/table/lab-mode.js). Use any slot as the creature the DM acts as (it goes on that
// creature's bar first, the way the + catalogue adds it), refill everything, and try a slot from the Lab's editor.
// PL.lab is set here: the bar, the reveal box, the verdict box and the save panel read it and decide by themselves.
// Only the Lab's table loads this file.
import { PL } from '../play/index.js';
import { board } from '../table-api.js';
import { B, BAR, DM } from './bar-state.js';
import { use, hideNext } from './bar-flow.js';
import { barMore, actAs } from './action-bar.js';
import { loadSlots, loadSpells } from '../../rules/srd/load.js';
import { sheetState } from '../../rules/character.js';

export { actAs };

/** Lab mode on: every step of play (each game log entry) goes to `step`. */
export function labMode(step) {
  PL.lab = { step };
}

const all = (A) => Object.entries(A.aslots || {}).filter(([, v]) => Array.isArray(v)).flatMap(([tab, v]) => v.map((t) => [tab, t]));
/** Put the slot `id` on the acting creature's bar (unless it is there already) and use it. */
export async function labUse(id) {
  const A0 = BAR.actor();
  if (!A0) return false;
  const add = await barMore();
  const [set, srd] = await Promise.all([loadSlots(true), loadSpells()]);
  if (B.aslots !== set) B.aslots = set; // the bar may not have asked for them yet (or has only the weapons and items: TM1.12.0)
  if (!B.srd || !B.srd.length) B.srd = srd;
  const s = set.get(id);
  if (!s) return false;
  const lc = String(s.name).toLowerCase();
  const find = (A) => all(A).find(([, t]) => t && (t.add === id || String(t.n).toLowerCase() === lc));
  let hit = find(A0);
  if (!hit) {
    add.setAdded(A0, id, true);
    hit = find(BAR.actor());
  }
  if (!hit) return false;
  const [tab, t] = hit;
  B.tab = tab === 'l' ? 't' : tab;
  BAR.redraw();
  use(BAR.actor(), t, tab);
  return true;
}

/** Everything back: each creature's uses, spell slots and resources (the slots added to its bar stay). */
export function labReset() {
  hideNext();
  B.queue = [];
  B.queued = null;
  B.smite = null;
  B.mon.clear();
  for (const t of board.V.tokens) {
    if (t.k !== 'p' || !t.ch) continue;
    const sh = sheetState(null);
    sh.ax = (t.sh && t.sh.ax) || [];
    if (DM.applySheet) DM.applySheet(t, sh);
  }
  BAR.redraw();
}

/** A slot from the Lab's editor: the table uses this version from now on. */
export async function labSlot(s) {
  if (!s || !s.id) return;
  const set = await loadSlots(true);
  set.add({ slots: [s] });
  BAR.redraw();
}
