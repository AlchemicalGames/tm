// The player's status line, the connection chip, the sound chip and the join card's show/hide.
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { rpPop } from './modes.js';
import { snd } from '../table/sound/mixer.js';
import { $, V } from '../table/table.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
export function rpSndChip() {
  const b = $('rpSnd');
  if (!b) return;
  b.hidden = !(V.loaded && snd.SFX_ON && (!snd.SFX_CTX || snd.SFX_CTX.state !== 'running'));
}
export function rpStat(t, bad) {
  const s = $('rpStat');
  if (s) {
    s.textContent = t || '';
    s.classList.toggle('bad', !!bad);
  }
}
export function rpChip(t) {
  const c = $('rpChip');
  if (!c) return;
  c.textContent = t || '';
  c.hidden = !t;
  const d = $('rpDot');
  if (d) d.classList.toggle('off', !!t);
}
export function rpShowCard(form) {
  $('rpCard').hidden = false;
  $('rpForm').hidden = !form;
  $('rpAgain').hidden = true;
  $('rpBar').hidden = true;
  rpChip('');
  rpPop(null);
}
