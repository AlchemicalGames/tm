// Raise and lower ground brushes, and the "working" pill.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './walls.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { touchTerr } from '../session.js';
import { $ } from './basics.js';
import { brushRect } from './place.js';
import { mapScene } from '../../../engine/scene/index.js';

// v42: Lower tool — each square under the brush steps down one level per stroke (right-drag steps up); level 0 = flat
export function elevStep(p, dr) {
  const b = brushRect(p);
  let ch = false;
  for (let x = b.x; x < b.x + b.n; x++)
    for (let y = b.y; y < b.y + b.n; y++) {
      if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
      const k = x + ',' + y;
      if (dr.seen.has(k)) continue;
      dr.seen.add(k);
      const was = mapScene.elev[k] || 0,
        nv = Math.max(0, Math.min(3, was + dr.step));
      if (nv === was) continue;
      if (nv) mapScene.elev[k] = nv;
      else delete mapScene.elev[k];
      ch = true;
    }
  if (ch) touchTerr();
  return ch;
}
export function elevAt(p, erase) {
  const b = brushRect(p),
    lvl = +$('elevLevel').value;
  let ch = false;
  for (let x = b.x; x < b.x + b.n; x++)
    for (let y = b.y; y < b.y + b.n; y++) {
      if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
      const k = x + ',' + y;
      if (erase) {
        if (mapScene.elev[k]) {
          delete mapScene.elev[k];
          ch = true;
        }
      } else if (mapScene.elev[k] !== lvl) {
        mapScene.elev[k] = lvl;
        ch = true;
      }
    }
  if (ch) touchTerr();
  return ch;
}
ed.edBusyT = 0;
ed.edFirst = false;
export function edBusy(on) {
  const b = $('edBusy');
  if (!b) return;
  if (on) {
    clearTimeout(ed.edBusyT);
    ed.edBusyT = 0;
    b.classList.toggle('first', ed.edFirst);
    $('edBusyTxt').textContent = ed.edFirst ? 'Loading map…' : 'Rendering…';
    b.hidden = false;
  } else if (!b.hidden && !ed.edBusyT)
    ed.edBusyT = setTimeout(() => {
      ed.edBusyT = 0;
      b.hidden = true;
      ed.edFirst = false;
    }, 150);
}
