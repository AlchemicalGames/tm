// A monster's stat card: a quick look on hover (DM only), or pinned in the right sidebar.
import { mod, signed } from '../../../core/ability.js';
import { emit } from '../../../plugins/host.js';
import { conditionName } from '../../../rules/condition-rules.js';
import { hpWords } from '../../../rules/dummy.js';
import { monBase, monOf } from '../../../rules/monster-list.js';
import { effectIconSvg, iconKey } from '../../../ui/effect-icons.js';
import { esc } from '../../../ui/html.js';
import { V } from '../../../viewer/board.js';
import { pageRole } from '../../../viewer/frame.js';
import { $, view } from '../../../viewer/view.js';
import { screenLink } from '../screen-link.js';
import { dmOn, scr } from '../screen/state.js';
import { badgeUnder } from '../tokens/effect-hover.js';
import { CONDMAP, mkEl } from '../tokens/kinds.js';
import { tokAt } from '../tokens/place.js';
import { SZW } from './srd.js';


/* ----- the stat card ----- */
export function mcDesc(d) {
  return esc(d)
    .replace(
      /^(Melee or Ranged Weapon Attack|Melee Weapon Attack|Ranged Weapon Attack|Melee Spell Attack|Ranged Spell Attack):/,
      '<i>$1:</i>',
    )
    .replace(/\bHit:/g, '<i>Hit:</i>')
    .replace(/\n+/g, '<br>');
}
export function mcFeats(title, L) {
  if (!L || !L.length) return '';
  return (
    (title ? '<h4>' + title + '</h4>' : '') +
    L.map((f) => '<p><b>' + esc(f[0]) + '.</b> ' + mcDesc(f[1]) + '</p>').join('')
  );
}
export function monCardHtml(m, t, pin) {
  const nm =
    t.nm && monBase(t.nm) !== m.n.toLowerCase()
      ? esc(t.nm) + ' <small>(' + esc(m.n) + ')</small>'
      : esc(t.nm || m.n);
  const hp = t.hpMax > 0 ? '<b>' + t.hp + '</b> / ' + t.hpMax : hpWords(m),
    cs = (t.cond || []).filter((c) => CONDMAP[c]).map((c) => (effectIconSvg(iconKey(c), CONDMAP[c][3], 12) || '') + esc(conditionName(t, c, CONDMAP[c][1])));
  const ln = (k, v, c) =>
    v ? '<div class="mcL' + (c ? ' ' + c : '') + '"><b>' + k + '</b> ' + esc(v) + '</div>' : '';
  return (
    (pin ? '<button class="mcX" aria-label="Close" title="Close (Esc)">\u00d7</button>' : '') +
    '<h3>' +
    nm +
    '</h3><div class="mcSub">' +
    SZW[m.z] +
    ' ' +
    esc(m.t) +
    ', ' +
    esc(m.a) +
    '</div>' +
    (cs.length ? '<div class="mcNow">' + cs.join(' \u00b7 ') + '</div>' : '') +
    '<div class="mcTop"><span><b>AC</b> ' +
    esc(m.ac) +
    '</span><span><b>HP</b> ' +
    hp +
    ' <small>(' +
    esc(m.hd) +
    ')</small></span><span><b>Speed</b> ' +
    esc(m.sp) +
    '</span></div>' +
    '<table class="mcAb"><tr>' +
    ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((a) => '<th>' + a + '</th>').join('') +
    '</tr><tr>' +
    m.ab.map((v) => '<td>' + v + ' <small>(' + signed(mod(v)) + ')</small></td>').join('') +
    '</tr></table>' +
    ln('Saving throws', m.sv) +
    ln('Skills', m.sk) +
    ln('Vulnerable', m.vu, 'weak') +
    ln('Resists', m.re, 'res') +
    ln('Immune', m.im, 'res') +
    ln('Condition immunities', m.ci, 'res') +
    ln('Senses', m.se) +
    ln('Languages', m.la) +
    '<div class="mcL"><b>Challenge</b> ' +
    m.cr +
    ' (' +
    Number(m.xp).toLocaleString() +
    ' XP) \u00b7 proficiency +' +
    m.pb +
    '</div>' +
    mcFeats('', m.tr) +
    mcFeats('Actions', m.ac2) +
    mcFeats('Bonus actions', m.ba) +
    mcFeats('Reactions', m.rx) +
    mcFeats('Legendary actions', m.lg) +
    '<div class="mcFoot">SRD 5.1 \u00b7 CC BY 4.0</div>'
  );
}
export const MC = { id: null, pin: false, t: 0, last: null };
// a monster's sheet (a pinned card: Stat card, the bar's sheet button, a click on the hover card) opens in
// the right sidebar, the way a player's sheet does; the hover card stays a quick look
let sheetSide = null;
function monSheetSide(C, t, m) {
  return import('../../../ui/side-panel.js').then((S) => {
    sheetSide ||= S.sidePanel({ id: 'monSheet', icon: 'skull', title: 'Monster', cls: 'monSheetP', onClose: () => {
      if (MC.pin) (MC.pin = false), (MC.id = null);
      const c = $('monCard');
      if (c && sheetSide && sheetSide.body.contains(c)) (c.hidden = true), c.classList.remove('pin'), document.body.append(c);
    } });
    if (!MC.pin || MC.id !== t.id) return;
    sheetSide.title(t.nm || m.n);
    if (C.parentNode !== sheetSide.body) sheetSide.body.append(C);
    C.hidden = false;
    sheetSide.open();
    C.scrollTop = 0;
  });
}
export function monCardShow(t, cx, cy, pin) {
  const m = monOf(t);
  if (!m) return;
  let C = $('monCard');
  if (!pin && C && MC.pin) return; // the sheet in the sidebar stays
  if (!C) {
    C = mkEl('div', 'vpop');
    C.id = 'monCard';
    C.setAttribute('role', 'dialog');
    C.setAttribute('aria-label', 'Stat card');
    document.body.append(C);
  }
  C.innerHTML = monCardHtml(m, t, pin);
  C.classList.toggle('pin', !!pin);
  C.hidden = false;
  MC.id = t.id;
  MC.pin = !!pin;
  if (pin) {
    const x = C.querySelector('.mcX');
    if (x) x.onclick = () => monCardHide(true);
    C.scrollTop = 0;
  }
  emit('monCard', C, m, t, !!pin); // roll buttons on a pinned card, rule tooltips (dnd plug-in)
  if (pin) {
    if (C.parentNode === document.body) C.hidden = true; // until it's in the sidebar
    return void monSheetSide(C, t, m);
  }
  const z = parseFloat(getComputedStyle(C).zoom) || 1,
    r = C.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight;
  let x = cx + 28;
  if (x + r.width > W - 8) x = cx - 28 - r.width;
  x = Math.max(8, Math.min(W - r.width - 8, x));
  const y = Math.max(8, Math.min(H - r.height - 8, cy - Math.min(r.height * 0.3, 120)));
  C.style.left = x / z + 'px';
  C.style.top = y / z + 'px';
}
export function monCardHide(pinToo) {
  clearTimeout(MC.t);
  const C = $('monCard');
  if (!C || C.hidden) return;
  if (MC.pin && !pinToo) return;
  if (MC.pin && sheetSide) return void sheetSide.close(); // it puts the card back
  C.hidden = true;
  MC.id = null;
  MC.pin = false;
}
export function monCardHover(e) {
  if (scr.ROLE !== 'dm') return;
  MC.last = e;
  clearTimeout(MC.t);
  if (!V.loaded || scr.ptr || scr.vTool || e.pointerType !== 'mouse' || !$('tokMenu').hidden) {
    monCardHide(false);
    return;
  }
  if (badgeUnder(e)) return void monCardHide(false); // an effect's own popup instead
  const t = tokAt(screenLink.toWorldPt(e)),
    ok = t && t.k !== 'p' && (dmOn() || e.shiftKey) && monOf(t);
  if (!ok) {
    monCardHide(false);
    return;
  }
  if (MC.pin && MC.id !== t.id) return;
  const C = $('monCard');
  if (C && !C.hidden && MC.id === t.id) return;
  MC.t = setTimeout(() => monCardShow(t, e.clientX, e.clientY, false), C && !C.hidden ? 60 : 280);
}
if (pageRole() === 'dm') {
  view.addEventListener('pointermove', monCardHover);
  view.addEventListener('pointerdown', () => monCardHide(false));
  view.addEventListener('pointerleave', () => {
    clearTimeout(MC.t);
    monCardHide(false);
  });
  view.addEventListener('wheel', () => monCardHide(false), { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && MC.pin) {
      monCardHide(true);
      return;
    }
    if (e.key === 'Shift' && MC.last && !e.repeat) {
      const q = MC.last;
      monCardHover({ clientX: q.clientX, clientY: q.clientY, pointerType: 'mouse', shiftKey: true });
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' && !dmOn()) monCardHide(false);
  });
}
{
  const st = document.createElement('style');
  st.textContent = `
#monCard{position:fixed;z-index:30;width:340px;max-height:min(calc(78vh / var(--ui,1)),720px);overflow:auto;pointer-events:none;background:#f4ead2;color:#2a1d12;border:1px solid #8a6a3a;border-radius:10px;padding:12px 14px 10px;box-shadow:0 12px 34px rgba(0,0,0,.55);font:12.5px/1.42 var(--font-body),system-ui,sans-serif}
#monCard.pin{pointer-events:auto}
.monSheetP .sideB{background:#f4ead2;border-radius:0 0 12px 12px;padding:0}.monSheetP #monCard{position:relative!important;left:auto!important;top:auto!important;width:auto;max-height:none;box-shadow:none;border:0;border-radius:0;zoom:1}.monSheetP #monCard .mcX{display:none}
#monCard h3{margin:0;font:700 17px Cinzel,Georgia,serif;color:#7a1a10;padding-right:22px}#monCard h3 small{font:600 12px var(--font-body),system-ui,sans-serif;color:#6a5040}
#monCard .mcSub{font-style:italic;color:#5a4636;margin:1px 0 6px}
#monCard .mcNow{display:inline-block;background:#7a1a10;color:#fff3e0;border-radius:6px;padding:1px 7px;margin:0 0 6px;font-weight:600;font-size:11.5px}.mcNow svg{vertical-align:-2px;margin-right:3px}
#monCard .mcTop{display:flex;flex-wrap:wrap;gap:4px 12px;border-top:2px solid #9a2a1a;border-bottom:2px solid #9a2a1a;padding:5px 0;margin-bottom:6px}
#monCard .mcAb{width:100%;border-collapse:collapse;text-align:center;margin:2px 0 6px}#monCard .mcAb th{color:#7a1a10;font-size:11px}#monCard .mcAb td{font-size:12px;padding:1px 0}#monCard .mcAb small{color:#6a5040}
#monCard .mcL{margin:1px 0}#monCard .mcL b,#monCard .mcTop b{color:#7a1a10}
#monCard .mcL.weak{background:rgba(200,40,20,.12);border-radius:4px;padding:0 4px;margin:2px -4px}#monCard .mcL.res{background:rgba(60,90,140,.1);border-radius:4px;padding:0 4px;margin:2px -4px}
#monCard h4{margin:9px 0 3px;font:700 14px Cinzel,Georgia,serif;color:#7a1a10;border-bottom:1px solid #9a2a1a}
#monCard p{margin:4px 0}#monCard p b{font-style:italic}
#monCard .mcFoot{margin-top:8px;font-size:10px;color:#8a7460;text-align:right}
#monCard .mcX{position:absolute;right:8px;top:6px;border:0;background:none;font-size:20px;line-height:1;color:#7a1a10;cursor:pointer;padding:2px 6px}
#tokMenu input[list]{background:var(--field);color:inherit;border:1px solid var(--line);border-radius:6px;padding:5px 7px;font:inherit;min-width:0}
.vpanel .mInfo{margin-top:2px}`;
  document.head.appendChild(st);
}
