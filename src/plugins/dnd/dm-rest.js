// @ts-check
// The DM's short and long rests (the play plug-in's clock): every character on the map, players' and NPCs with a sheet.
// A short rest gives back only what a class, a feature or an item says it does; conditions stay, apart from those whose time
// runs out in that hour (the clock ends them). A long rest puts everything right, conditions too; item charges by their own
// rules (rules/charges.js), and what is used up for good stays so.
import { game, board } from '../table-api.js';
import { PL } from '../play/index.js';
import { rest, sheetState } from '../../rules/character.js';
import { resourcesOf } from '../../rules/actions.js';
import { afterLong } from '../../rules/charges.js';
import { loadSlots } from '../../rules/srd/load.js';
import { itemsOf } from '../../rules/gear.js';
import { B, BAR, DM } from './bar-state.js';
import { loadArmoury } from './armoury-dm.js';
import { applySheet, charOf, hooks, log, refreshSheet, sendSheet, setCharHp } from './dm.js';

let set = null; // the slot files, for what an item's charges say
const slotOf = (id) => (set && set.get(id)) || null;
/** Uses that a short rest gives back: the class's and features' (`us…`), and items charged on a short rest. */
const shortUses = (c, sh) => [...resourcesOf(c).filter((x) => x.per === 'short').map((x) => x.id), ...Object.keys(sh.rs).filter((k) => /^us[0-9a-z]{6}$/.test(k) || ((slotOf(k) || {}).charges || {}).per === 'short')];
/** How many of each item (by its slot) this character carries. */
function counts(c, sh) {
  const by = new Map();
  for (const x of set && set.carried ? set.carried(itemsOf(c, sh), sh.iu) : []) by.set(x.s.id, sh.qn && sh.qn[x.s.id] !== undefined ? sh.qn[x.s.id] : x.q);
  return (id) => by.get(id) || 1;
}

/** A condition ends as it would by hand, with what hangs on it (a spell kept up, a grapple); in person, before the play part has started, it just ends. */
const end = (t, k) => (DM.setCond ? DM.setCond(t, k, 0, null) : game.dispatch({ type: 'removeCondition', tokenId: t.id, cond: k }));

/** From here on the clock's rests are carried out (dm.js, at the start). */
export function restStart() {
  const long = (t, c) => {
    const sh = sheetState(t.sh);
    if (t.mxd) game.dispatch({ type: 'restoreMaxHp', tokenId: t.id, rest: true });
    const r = rest(c, { hp: t.hp, thp: t.thp || 0, sh }, 'long');
    const back = afterLong(sh, { slot: slotOf, carried: counts(c, sh) });
    applySheet(t, { ...r.sh, rs: back.rs, dy: back.dy });
    delete t.aw;
    // (exhaustion goes down one level)
    for (const k of [...(t.cond || [])]) if (k !== 'dead' && !(k === 'lifedrain' && t.mxd) && !(k === 'exhaustion' && (t.cond || []).includes('dead'))) end(t, k);
    setCharHp(t, t.mxd ? Math.min(r.hp, t.hpMax) : r.hp, r.thp);
    const said = back.said.filter((x) => x.back > 0).map((x) => `${x.n} +${x.back}`);
    if (said.length) log(t, [[t.nm || 'Someone', 1], [`: charges back at dawn: ${said.join(', ')}`]]);
  };
  const short = (t, c) => {
    const r = rest(c, { hp: t.hp, thp: t.thp || 0, sh: t.sh }, 'short', shortUses(c, sheetState(t.sh)));
    applySheet(t, r.sh);
    hooks.rested.forEach((fn) => fn(t));
  };
  const everyone = (kind) => {
    for (const t of board.V.tokens) {
      const c = t.k === 'p' || t.npc ? charOf(t) : null;
      if (!c) continue;
      delete t.rrN; // Relentless Rage starts at DC 10 again
      (kind === 'short' ? short : long)(t, c);
      sendSheet(t);
    }
    game.tokChanged();
    refreshSheet();
    if (BAR.redraw) BAR.redraw();
  };
  PL.restHooks.push((kind) => {
    set = B.aslots;
    const charged = board.V.tokens.some((t) => Object.keys((t.sh && t.sh.rs) || {}).some((k) => /^(arm|my)\./.test(k)));
    if (set || !charged) return everyone(kind);
    // in person the bar may not have loaded them yet
    loadArmoury().then(() => loadSlots(true)).then((s) => (set = s)).catch(() => {}).then(() => everyone(kind));
  });
}
