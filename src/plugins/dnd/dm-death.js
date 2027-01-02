// @ts-check
// deaths on the DM table. A player's death save with Settings → Rules "Show death saves" off reaches the
// DM table as a number only it sees (play plug-in, dm.js deathSaveSecret); the marks go on the character here.
import { game, ui } from '../table-api.js';
import { deathSave, sheetState } from '../../rules/character.js';
import { applySheet, log, sendSheet, setCharHp } from './dm.js';
import { dock } from '../play/index.js';
import { board } from '../table-api.js';
import { esc } from '../../ui/html.js';

/** The rules say this character is dead: the DM decides (rules help, never enforce). `title` and `why` for the card, `how` for the log. */
export function askDead(t, { title, why, how }) {
  for (const old of document.querySelectorAll('.dnMassive')) if (old.dataset.id === t.id) old.remove();
  const el = document.createElement('div');
  el.className = 'dnSaveP dnMassive';
  el.dataset.id = t.id;
  el.innerHTML = `<h3>${esc(title)}: ${esc(t.nm || 'They')} dead?</h3><p>${esc(why)}</p><div class="row"><button type="button" class="primary" data-m="1">Dead</button><button type="button" data-m="0">No, just down</button></div>`;
  el.onclick = (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    el.remove();
    if (b.dataset.m !== '1' || (t.cond || []).includes('dead')) return;
    game.dispatch({ type: 'setStats', tokenId: t.id, stats: { cond: [...(t.cond || []).filter((c) => c !== 'unconscious'), 'dead'] } });
    sendSheet(t);
    log(t, [[t.nm || 'Someone', 1], [` died (${how})`]]);
  };
  dock(el);
  return el;
}
const asked = new Map(); // token id -> its card: only that one is taken back, never a newer card about something else
/** Once a second: three failed death saves, however they came (rolled, hit while down, marked by hand), ask once. */
export function dyingTick() {
  for (const t of board.V.tokens) {
    if (t.k !== 'p') continue;
    const lost = !(t.hp > 0) && t.hpMax > 0 && sheetState(t.sh).ds[1] >= 3;
    if (!lost || (t.cond || []).includes('dead')) {
      asked.get(t.id)?.remove();
      asked.delete(t.id);
    } else if (!asked.has(t.id)) {
      const card = askDead(t, { title: 'Three failed death saves', why: 'By the rules that’s the end, unless something steps in.', how: 'three failed death saves' });
      asked.set(t.id, card);
    }
  }
}

/** a player's secret death save (play plug-in): the DM table marks it; a natural 20 brings them up for all to see. */
export function secretDeathSave({ id, d20, total = d20 }) {
  const t = game.tokById(id);
  if (!t || t.k !== 'p') return;
  const s = sheetState(t.sh);
  const out = deathSave(s.ds, d20, total);
  if (out.outcome === 'up') {
    setCharHp(t, 1);
    ui.toast(t.nm + ': a natural 20, back up with 1 HP!');
  } else {
    applySheet(t, { ...s, ds: out.ds });
    const words = { stable: 'three successes, stable.', dead: 'three failures. You decide what happens now.' }[out.outcome];
    ui.toast(t.nm + ' (death save ' + d20 + '): ' + (words || (total >= 10 ? 'a success.' : 'a failure.')), true);
  }
  game.tokChanged();
  sendSheet(t);
}
