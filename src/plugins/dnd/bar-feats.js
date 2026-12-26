// @ts-check
// What a character's feats and features do from the bar beside a slot's own blocks: temporary hit points for those near (Inspiring
// Leader), a spell armed to do its most (Overchannel) and what that costs, a weapon's damage dice rolled again (Savage Attacker).
// Reached through bar-more.js, so it loads with the first thing that needs it.
import { creatures } from './creatures.js';
import { board, game, ui } from '../table-api.js';
import { PL } from '../play/index.js';
import { gapFt } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { B, BAR, nm } from './bar-state.js';
import { heal, log, roll, showNext } from './bar-flow.js';
import { esc } from '../../ui/html.js';

/** Temporary hit points for the user and those of its side within 30 ft (or as far as it says, round the companion that gives them), as many
 *  as the feature reaches, whoever has the fewest first. */
export async function party(A, t) {
  const from = (t.pxFrom && game.tokById(t.pxFrom.id)) || A.t;
  const near = creatures().filter((x) => x.id !== A.t.id && x.lv === A.t.lv && !x.hide && (x.k === 'p') === (A.t.k === 'p') && !(x.cond || []).some((c) => c === 'dead' || c === 'unconscious') && gapFt(from, x, CELL) <= (t.partyFt || 30))
    .sort((a, b) => (a.thp || 0) - (b.thp || 0));
  const who = [...(gapFt(from, A.t, CELL) <= (t.partyFt || 30) ? [A.t] : []), ...near].slice(0, t.party);
  const r = t.tempDice ? await roll(A, { dice: t.tempDice, bonus: t.temp ? [{ v: t.temp, k: 'Modifier' }] : [], label: `${t.n}: temporary HP` }) : null;
  const n = r ? Math.max(1, r.total) : t.temp;
  for (const x of who) heal(A, x, n, { temp: 1, spell: t.n, ...(r ? { rid: r.id } : {}) });
  log(A, { ...t, ann: `${t.n}: ${n} temporary hit points for ${who.map(nm).join(', ')}` }, null, true);
}

const USED = 'overch'; // the counter on the sheet: a long rest clears it
/** Overchannel is pressed: the next spell that can use it does the most damage. Pressed again: not after all. */
export function arm(A, t) {
  const on = B.over !== A.t.id;
  B.over = on ? A.t.id : '';
  B.overTo = t.over;
  const used = ((A.st.sh.rs || {})[USED]) || 0;
  ui.toast(on ? `${t.n} is ready: your next damaging spell of 5th level or lower does its most${used ? `, and hurts you (${used + 1}d12 for each level of its slot)` : ''}.` : `${t.n}: not this time.`, true);
}
/** An overchannelled spell was cast at this level: used, and from the second time before a long rest it hurts its caster. */
export async function overPaid(A, t, level) {
  B.over = '';
  const used = ((A.st.sh.rs || {})[USED]) || 0;
  BAR.patch(A, (sh) => { sh.rs = { ...(sh.rs || {}), [USED]: used + 1 }; });
  if (!used) return;
  // no type in its words: nothing the caster has resists it
  const r = await roll(A, { dice: Array(Math.min(40, (used + 1) * level)).fill(12), bonus: [], label: `Overchannel → ${nm(A.t)}: damage`.slice(0, 80), to: A.t.id, pend: 1 });
  if (r && B.role === 'player') B.pend.set(r.id, { A, t, tgt: A.t, r, kind: 'dmg' });
}

/** The weapon's own damage dice again, for the better total: `own` of them from the first, and from `second` on a critical hit (-1: none). */
export function damageAgain(A, t, r, own, second, by) {
  if (PL.lab) return;
  const at = [...Array(own).keys(), ...(second >= 0 ? [...Array(own).keys()].map((i) => i + second) : [])].filter((i) => i < r.dice.length);
  if (!at.length) return;
  const old = at.reduce((n, i) => n + r.res[i], 0);
  showNext(A, `${esc(t.n)} damage: <b>${r.total}</b> — ${esc(by.n)}?`, [[`Reroll ${at.map((i) => `${r.res[i]} (d${r.dice[i]})`).join(', ')}`, false, () => {
    B.once = { ...(B.once || {}), [by.id]: B.turnKey };
    roll(A, { dice: at.map((i) => r.dice[i]), bonus: [{ v: -old, k: 'the old dice' }], label: `${t.n}: ${by.n} (better total)`.slice(-80), of: r.id });
  }], ['Keep', false, () => {}]], 'wait');
}
