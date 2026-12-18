// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens-3.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import './speed.js'; // load order, as v63 ran
import './tokens-2.js'; // load order, as v63 ran
import './tokens-3.js'; // load order, as v63 ran
import { mkEl } from './tokens.js';
import { renderTplPanel } from './tv-2.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { ANIM_STILL, CELL, TAU, WIND, fxPuff } from '../../../stamps/art/index.js';
import { FX } from '../screen/spell-areas.js';

/* spell area panel: what the chosen effect does, and Line / Ring for walls */
export function fxPanelLine(P) {
  const F = FX[vs.TPLC.fx];
  if (!F) return;
  const box = mkEl('div', 'row');
  box.style.cssText = 'gap:6px;align-items:center;flex-wrap:wrap';
  const dot = mkEl('span');
  dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex:none;background:' + F.col;
  const nm = mkEl('b', null, F.n);
  box.append(dot, nm);
  if (F.dt || F.blk) {
    const tg = mkEl('span', null, F.blk ? 'blocks movement' : F.dt > 2 ? '20 ft per square' : 'difficult terrain');
    tg.style.cssText =
      'font-size:11px;padding:1px 6px;border-radius:8px;background:rgba(255,214,110,.16);color:#ffd66e';
    box.append(tg);
  }
  if (F.shapes && F.shapes.length > 1) {
    const sg = mkEl('span', 'seg');
    F.shapes.forEach((k) => {
      const b = mkEl('button', 'sm' + (vs.TPLC.sh === k ? ' on' : ''), k === 'ring' ? 'Ring' : 'Line');
      b.onclick = () => {
        if (vs.TPLC.sh === k) return;
        vs.TPLC = { ...vs.TPLC, sh: k, ft: k === 'ring' ? 10 : 60 };
        renderTplPanel();
        draw();
      };
      sg.append(b);
    });
    box.append(sg);
  }
  P.append(box);
  P.append(mkEl('p', 'hint', F.tip));
}
