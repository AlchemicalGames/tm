// The Spell areas panel: pick a spell or a shape, its size and damage, and the areas on the map.
import { $ } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { CASTN, removeScar, SCARC } from './scars.js';
import { fxPanelLine, fxShapeOk } from './spell-cast.js';
import { mkEl, SHAPES, SPELLS } from '../tokens/kinds.js';
import { tokChanged } from '../tokens/place.js';
import { mapScene } from '../../../engine/scene/index.js';
import { DMG, FX, fxCol, fxName } from './spell-areas.js';
import { scr } from './state.js';
import { screenLink } from '../screen-link.js';
/* ---------- spell area panel ---------- */
export function renderTplPanel() {
  const P = $('tplPanel');
  P.textContent = ''; // the title is the sidebar's
  const pr = mkEl('div', 'row'),
    ps = mkEl('select');
  ps.style.flex = '1';
  ps.setAttribute('aria-label', 'Spell');
  const o0 = mkEl('option', null, 'Pick a spell…');
  o0.value = '';
  ps.append(o0);
  {
    const grp = {};
    SPELLS.forEach((sp, i) => {
      const gn = sp[5] && FX[sp[5]] ? FX[sp[5]].g : 'Damage';
      let og = grp[gn];
      if (!og) {
        og = document.createElement('optgroup');
        og.label = gn;
        grp[gn] = og;
        ps.append(og);
      }
      const o = mkEl('option', null, sp[0] + ' · ' + sp[2] + ' ft ' + sp[1]);
      o.value = i;
      if (scr.TPLC.nm === sp[0]) o.selected = true;
      og.append(o);
    });
  }
  ps.onchange = () => {
    const sp = SPELLS[+ps.value];
    if (!sp) return;
    scr.TPLC = { ...scr.TPLC, nm: sp[0], sh: sp[1], ft: sp[2], w: sp[3], dmg: sp[4], fx: sp[5] || null };
    renderTplPanel();
    draw();
  };
  pr.append(ps);
  P.append(pr);
  fxPanelLine(P);
  const sr = mkEl('div', 'seg');
  SHAPES.forEach(([k, l]) => {
    const b = mkEl('button', 'sm' + (scr.TPLC.sh === k ? ' on' : ''), l);
    b.onclick = () => {
      scr.TPLC = { ...scr.TPLC, sh: k, nm: '', fx: fxShapeOk(scr.TPLC.fx, k) ? scr.TPLC.fx : null };
      renderTplPanel();
      draw();
    };
    sr.append(b);
  });
  if (!(FX[scr.TPLC.fx] && FX[scr.TPLC.fx].shapes)) P.append(sr);
  const dr = mkEl('div', 'row'),
    lab = mkEl(
      'label',
      null,
      scr.TPLC.sh === 'sphere' || scr.TPLC.sh === 'cylinder' || scr.TPLC.sh === 'emanation' || scr.TPLC.sh === 'ring'
        ? 'Radius'
        : scr.TPLC.sh === 'cube' || scr.TPLC.sh === 'square'
          ? 'Side'
          : 'Length',
    ),
    fi = mkEl('input');
  fi.type = 'number';
  fi.min = 5;
  fi.max = 300;
  fi.step = 5;
  fi.value = scr.TPLC.ft;
  fi.style.width = '70px';
  fi.oninput = () => {
    const v = Math.max(5, Math.min(300, Math.round((+fi.value || 5) / 5) * 5));
    scr.TPLC.ft = v;
    scr.TPLC.nm = '';
    draw();
  };
  dr.append(lab, fi, mkEl('span', null, 'ft'));
  if (scr.TPLC.sh === 'line') {
    const wi = mkEl('input');
    wi.type = 'number';
    wi.min = 5;
    wi.max = 60;
    wi.step = 5;
    wi.value = scr.TPLC.w || 5;
    wi.style.width = '60px';
    wi.oninput = () => {
      scr.TPLC.w = Math.max(5, Math.min(60, Math.round((+wi.value || 5) / 5) * 5));
      draw();
    };
    dr.append(mkEl('label', null, 'Wide'), wi, mkEl('span', null, 'ft'));
  }
  P.append(dr);
  const cr = mkEl('div', 'sws');
  DMG.forEach(([k, c]) => {
    const b = mkEl('button', 'sw' + (scr.TPLC.dmg === k ? ' on' : ''));
    b.style.background = c;
    b.title = k.charAt(0).toUpperCase() + k.slice(1);
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      scr.TPLC.dmg = k;
      renderTplPanel();
      draw();
    };
    cr.append(b);
  });
  P.append(cr);
  const mr = mkEl('label', 'row');
  mr.style.cursor = 'pointer';
  mr.title =
    'Fire leaves ash and little flames, cold leaves frost, acid sizzling pools… until the map is reloaded or Reset';
  const mc = mkEl('input');
  mc.type = 'checkbox';
  mc.checked = scr.SCAR_ON;
  mc.onchange = () => {
    scr.SCAR_ON = mc.checked;
  };
  mr.append(mc, mkEl('span', null, 'Leave marks on the ground'));
  P.append(mr);
  {
    const here = V.tpls.filter((T) => T.lv === mapScene.cur),
      sc = (V.scars || []).filter((S) => S.lv === mapScene.cur),
      ids = [];
    here.forEach((T) => ids.push(T.id));
    sc.forEach((S) => {
      if (!ids.includes(S.id)) ids.push(S.id);
    });
    ids.sort((a, b) => (CASTN.get(a) || 0) - (CASTN.get(b) || 0));
    if (ids.length) {
      const box = mkEl('div', 'tpll');
      box.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin:6px 0;max-height:190px;overflow:auto';
      const cnt = {};
      ids.forEach((id) => {
        const T = here.find((x) => x.id === id),
          S = sc.find((x) => x.id === id),
          R = T || S,
          base = R.nm || fxName(R) || R.sh.charAt(0).toUpperCase() + R.sh.slice(1),
          num = (cnt[base] = (cnt[base] || 0) + 1);
        const row = mkEl('div', 'row');
        row.style.cssText = 'gap:6px;align-items:center';
        if (T) {
          row.onmouseenter = () => {
            if (scr.HOVT !== id) {
              scr.HOVT = id;
              draw();
            }
          };
          row.onmouseleave = () => {
            if (scr.HOVT === id) {
              scr.HOVT = null;
              draw();
            }
          };
        }
        const dot = mkEl('span');
        dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex:none;background:' + fxCol(R);
        const nm = mkEl('span', null, base + (num > 1 ? ' ' + num : '') + ' · ' + R.ft + ' ft' + (T ? '' : ' (marks)'));
        nm.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        row.append(dot, nm);
        if (T && S) {
          const a = mkEl('button', 'sm', 'Area');
          a.title = 'Remove the area (the outline you see when hovering), keep the marks on the ground';
          a.onclick = () => {
            V.tpls = V.tpls.filter((x) => x.id !== id);
            tokChanged();
            renderTplPanel();
          };
          row.append(a);
          const m = mkEl('button', 'sm', 'Marks');
          m.title = 'Remove the marks on the ground, keep the area';
          m.onclick = () => {
            removeScar(id);
            tokChanged();
            renderTplPanel();
          };
          row.append(m);
        }
        const x = mkEl('button', 'sm danger', '✕');
        x.title = 'Remove this spell (area and its marks)';
        x.setAttribute('aria-label', 'Remove ' + base);
        x.onclick = () => {
          V.tpls = V.tpls.filter((q) => q.id !== id);
          removeScar(id);
          tokChanged();
          renderTplPanel();
        };
        row.append(x);
        box.append(row);
      });
      P.append(box);
    }
  }
  const n = V.tpls.filter((T) => T.lv === mapScene.cur).length,
    nm2 = (V.scars || []).filter((S) => S.lv === mapScene.cur).length,
    xr = mkEl('div', 'row'),
    cl = mkEl('button', 'sm', 'Clear areas' + (n ? ' (' + n + ')' : ''));
  cl.disabled = !n;
  cl.onclick = () => {
    V.tpls = V.tpls.filter((T) => T.lv !== mapScene.cur);
    tokChanged();
    renderTplPanel();
  };
  const cm = mkEl('button', 'sm', 'Clear marks' + (nm2 ? ' (' + nm2 + ')' : ''));
  cm.disabled = !nm2;
  cm.onclick = () => {
    (V.scars || []).filter((S) => S.lv === mapScene.cur).forEach((S) => SCARC.delete(S.id));
    V.scars = (V.scars || []).filter((S) => S.lv !== mapScene.cur);
    tokChanged();
    renderTplPanel();
  };
  xr.append(cl, cm);
  P.append(xr);
  P.append(
    mkEl(
      'p',
      'hint',
      scr.TPLC.sh === 'emanation'
        ? 'Click a token: the area spreads from it and moves with it. A square is hit when its centre is inside.'
        : (FX[scr.TPLC.fx] && FX[scr.TPLC.fx].mv
            ? 'Click to place it. Drag it to move it: with this tool anywhere on it, or with no tool by its middle. '
            : 'Click to place (snaps to grid corners, edge middles and square centres), drag to aim. ') +
            'A square is hit when its centre is inside; creatures inside get a coloured ring.',
    ),
  );
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { renderTplPanel });
