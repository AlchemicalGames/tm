// TM1.19.0: deaths on the DM table. A player's death save with Settings → Rules "Show death saves" off reaches the
// DM table as a number only it sees (play plug-in, dm.js deathSaveSecret); the marks go on the character here.
import { TABLE } from '../table-api.js';
import { deathSave, sheetState } from '../../rules/character.js';
import { applySheet, sendSheet, setCharHp } from './dm.js';

/** TM1.19.0: a player's secret death save (play plug-in): the DM table marks it; a natural 20 brings them up for all to see. */
export function secretDeathSave({ id, d20 }) {
  const t = TABLE.tokById(id);
  if (!t || t.k !== 'p') return;
  const s = sheetState(t.sh);
  const out = deathSave(s.ds, d20);
  if (out.outcome === 'up') {
    setCharHp(t, 1);
    TABLE.toast(t.nm + ': a natural 20, back up with 1 HP!');
  } else {
    applySheet(t, { ...s, ds: out.ds });
    const words = { stable: 'three successes, stable.', dead: 'three failures. You decide what happens now.' }[out.outcome];
    TABLE.toast(t.nm + ' (death save ' + d20 + '): ' + (words || (d20 >= 10 ? 'a success.' : 'a failure.')), true);
  }
  TABLE.tokChanged();
  sendSheet(t);
}
