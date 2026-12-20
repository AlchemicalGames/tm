// The party: kept on this computer and as a file, placed on the map, and numbered names for copies.
import { prefs } from '../prefs.js';
import { $ } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { freeSpots, snapTok, tokChanged, tokId } from './place.js';
import { szNear } from './kinds.js';
import { renderTokPanel } from '../screen/side-panels.js';
import { mapScene } from '../../../engine/scene/index.js';
import { toast } from '../screen/toast.js';
import { scr } from '../screen/state.js';
import { setTool } from '../screen/tools.js';
import { screenLink } from '../screen-link.js';
/* ---------- party (saved on this computer; also as a file) ---------- */
export const PKEY = 'party';
/** The party kept on this computer, read once the token code has loaded (screen/side-panels.js calls it as it loads). */
export function readSavedParty() {
  try {
    const p = JSON.parse(prefs.getItem(PKEY) || 'null');
    if (p && Array.isArray(p.members))
      scr.PARTY = {
        name: String(p.name || 'My party'),
        members: p.members
          .filter((m) => m && m.nm)
          .map((m) => ({
            id: m.id || tokId(),
            nm: String(m.nm).slice(0, 32),
            col: m.col || '#3f8f4f',
            sz: szNear(+m.sz || 1),
          })),
      };
  } catch {
    // storage may be unavailable: start with an empty party
  }
}
export const saveParty = () => {
  if (scr.ROLE === 'tv') return;
  try {
    prefs.setItem(PKEY, JSON.stringify(scr.PARTY));
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
};
export async function saveFileOut(name, text) {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      if (!saveFileOut.dl) saveFileOut.dl = await window.claude.use('downloads');
      await saveFileOut.dl.save({ filename: name, data: text });
      toast('Saved ' + name);
      return;
    }
  } catch (err) {
    const code = err && err.code;
    if (code === 'declined') {
      toast('Save cancelled');
      return;
    }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
    toast('Saved ' + name);
  } catch (e) {
    toast('Couldn’t save the file here.');
  }
}
export function loadPartyText(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    toast('That file isn’t a party file.');
    return;
  }
  if (!d || d.tme !== 'party' || !Array.isArray(d.members)) {
    toast('That file isn’t a party file saved from the viewer.');
    return;
  }
  scr.PARTY = {
    name: String(d.name || 'Party').slice(0, 40),
    members: d.members
      .filter((m) => m && m.nm)
      .slice(0, 20)
      .map((m) => ({
        id: tokId(),
        nm: String(m.nm).slice(0, 32),
        col: /^#[0-9a-f]{6}$/i.test(m.col) ? m.col : '#3f8f4f',
        sz: szNear(+m.sz || 1),
      })),
  };
  saveParty();
  renderTokPanel();
  toast('Party loaded: ' + scr.PARTY.name + ' (' + scr.PARTY.members.length + ')');
}
export function partyTok(m) {
  return V.tokens.find((t) => t.pid === m.id);
}
export function startPlace(list, label) {
  scr.PLACE = { list, label };
  setTool('place');
  $('toolPill').textContent = 'Click the map where ' + label + ' should go · Esc cancels';
}
export function placeAt(p) {
  if (!scr.PLACE) return;
  const L = scr.PLACE.list,
    moving = new Set(L.map((x) => x.pid && V.tokens.find((t) => t.pid === x.pid)).filter(Boolean)),
    sp = freeSpots(p.x, p.y, L.length, moving);
  L.forEach((d, j) => {
    let t = d.pid ? V.tokens.find((q) => q.pid === d.pid) : null;
    if (!t) {
      t = {
        id: tokId(),
        k: d.k,
        nm: d.nm,
        sz: d.sz,
        col: d.col || null,
        cond: [],
        hide: !!d.hide,
        lv: mapScene.cur,
        x: 0,
        y: 0,
        ...(d.pid ? { pid: d.pid } : {}),
        ...(d.hp > 0 ? { hpMax: d.hp, hp: d.hp } : {}),
      };
      if (d.mon) t.mon = d.mon;
      if (d.ch) Object.assign(t, { ch: d.ch, npc: 1 }); // an NPC from Add NPC, with its own sheet
      V.tokens.push(t);
    }
    t.lv = mapScene.cur;
    const [x, y] = snapTok(sp[j][0], sp[j][1], t.sz);
    t.x = x;
    t.y = y;
  });
  const lab = scr.PLACE.label;
  setTool(null);
  tokChanged();
  if (!$('tokPanel').hidden) renderTokPanel();
  toast(lab.charAt(0).toUpperCase() + lab.slice(1) + ' placed. Drag to move; right-click for conditions.');
}
export function placeParty() {
  const M = scr.PARTY.members;
  if (!M.length) {
    toast('Add your party members first.');
    return;
  }
  const st = mapScene.objects.find((o) => o.type === 'partystart');
  const list = M.map((m) => ({ k: 'p', nm: m.nm, sz: m.sz, col: m.col, pid: m.id }));
  if (st) {
    scr.PLACE = { list, label: 'the party' };
    placeAt({ x: st.x, y: st.y });
  } else startPlace(list, 'the party');
}
// "Goblin" ×3 → Goblin 1, Goblin 2, Goblin 3 (continuing after any goblins already on the map)
export function numbered(base, n) {
  const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: (\\d+))?$'),
    same = V.tokens.filter((t) => re.test(t.nm));
  if (n === 1 && !same.length) return [base];
  let max = 0;
  same.forEach((t) => {
    const m = t.nm.match(re);
    if (m[1]) max = Math.max(max, +m[1]);
    else {
      t.nm = base + ' 1';
      max = Math.max(max, 1);
    }
  });
  return Array.from({ length: n }, (_, j) => base + ' ' + (max + j + 1));
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { saveFileOut, saveParty });
