// TM1.25.3 (Hugh): when damage drops the last enemy still standing in the fight, the DM is asked whether combat ends.
// End combat: it ends once the finisher has played (the slow motion isn't cut short); Keep fighting: nothing changes
// (more are coming, or one is hiding). Settings → Rules "Ask to end combat on the last kill" (on) turns the question off.
import { TABLE } from '../table-api.js';
import { dock } from '../play/index.js';

const FIN_MS = 3200; // about how long the finisher's slow motion runs
let open = null;

/** Ask (once at a time). `fin`: the finisher is playing, so ending waits for it. */
export function askEndCombat(t, fin) {
  if (open || !TABLE.CB || !TABLE.CB.on || !TABLE.cbEndCombat) return;
  const box = document.createElement('div');
  box.className = 'round';
  box.id = 'dnEndAsk';
  box.style.padding = '10px 12px';
  box.innerHTML = '<p style="margin:0 0 8px"></p><div class="row" style="display:flex;gap:6px;justify-content:flex-end"><button type="button" data-n title="Combat goes on: more enemies are coming, or one is hiding">Keep fighting</button><button type="button" class="primary" data-y title="Combat ends once the finisher has played">End combat</button></div>';
  box.querySelector('p').textContent = `${t.nm || 'That'} was the last enemy. End combat?`;
  const end = () => {
    box.remove();
    open = null;
  };
  box.querySelector('[data-n]').onclick = end;
  box.querySelector('[data-y]').onclick = () => {
    end();
    setTimeout(() => TABLE.CB.on && TABLE.cbEndCombat(), fin ? FIN_MS : 0);
  };
  open = box;
  dock(box);
}
