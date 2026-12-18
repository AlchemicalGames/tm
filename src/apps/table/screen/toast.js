// The short message at the bottom of a table screen. The TV shows only the ones meant for it (a level change).
import { scr } from './state.js';
import { $ } from '../../../viewer/view.js';

let toastT = 0;

export function toast(m, tv) {
  if (scr.ROLE === 'tv' && !tv) return;
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 3200);
}
