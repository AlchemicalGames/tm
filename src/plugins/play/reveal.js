// @ts-check
// The DM table only: every DM roll plays on the DM's screen first, in private. Its dice stay up, and this
// pop-up beside them asks what the players see:
//   Show players       every player sees a replay of the same roll;
//   Modify and show    a number box with the total: players see dice that land on the new total ("+ DM's change" only
//                      on the DM's screen and log);
//   Hide               nobody else sees it (the log keeps it as hidden).
// A roll with a target also gets the dnd plug-in's buttons (Hit / Critical / Missed, Apply / Half / Missed / Double, via
// PL.revealHooks), so one click decides both. Nothing reaches players until the DM picks; a roll left alone stays private.
// Monster saves rolled together share one pop-up (a batch).
import { net } from '../table-api.js';
import { PL, release, toPlayer, toPlayers } from './state.js';
import { forceTotal } from '../../rules/dice.js';
import { dock } from './dock.js';
import { esc } from '../../ui/html.js';

const st = document.createElement('style');
st.textContent = `
#plReveal{position:fixed;z-index:32;display:flex;flex-direction:column;gap:8px;left:50%;width:max-content;max-width:calc((100vw - 24px) / var(--ui,1));bottom:calc((var(--hudB,108px) + 74px) * var(--ui,1));transform:translateX(-50%) scale(var(--ui,1));transform-origin:50% 100%}
.plConfirm{position:relative;width:330px;box-sizing:border-box;background:var(--panel);border:1px solid var(--accent);border-radius:12px;padding:10px 12px;box-shadow:0 14px 40px rgba(0,0,0,.6);font:13px/1.4 var(--font-body),system-ui,sans-serif;color:var(--text);animation:dnPop .2s ease-out}
.plConfirm h4{margin:0 22px 2px 0;font:600 14px var(--font-body),system-ui,sans-serif;color:var(--text)}.plConfirm h4 b{color:var(--gold2);font-size:16px}.plConfirm .chg{color:#ffb35a}
.plConfirm .sub,.plConfirm .why{color:var(--muted);font-size:11.5px}.plConfirm .why{margin:4px 0 0}
.plConfirm .x{all:unset;position:absolute;top:6px;right:6px;cursor:pointer;width:20px;height:20px;text-align:center;line-height:20px;border-radius:6px;color:var(--muted)}
.plConfirm .cfCard{margin:6px 0 0}.plConfirm .tc{background:#1b1e26;border:1px solid #333a47;border-radius:9px;padding:6px 8px}
.plConfirm .tc .top{display:flex;gap:10px;align-items:baseline}.plConfirm .tc .nm{flex:1;font-weight:600;color:var(--gold2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.plConfirm .tc b{color:var(--gold2)}.plConfirm .tc i{color:#ff8a6a;font-style:normal;font-size:11px}.plConfirm .tc em{color:#7fd1ff;font-style:normal}
.plConfirm .ln{font-size:11.5px;color:#c9c3b2}.plConfirm .ln b{color:var(--muted);font-weight:600;margin-right:3px}.plConfirm .ln.cond{color:#ffd36e}.plConfirm .ln.weak{color:#ff8a70}
.plConfirm .sel{display:flex;gap:6px;align-items:center;margin-top:6px;font-size:12px;color:var(--muted)}.plConfirm select{font:inherit;font-size:12px;background:var(--field);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:2px 4px}
.plConfirm .modes,.plConfirm .acts{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.plConfirm .rows div{display:flex;justify-content:space-between}.plConfirm .rows b{color:var(--gold2)}
.plConfirm button{font:600 12px var(--font-body),system-ui,sans-serif;color:var(--text);background:var(--btn);border:1px solid var(--line);border-radius:8px;padding:6px 11px;cursor:pointer}
.plConfirm button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.plConfirm button.sug{background:#ffd84a;border-color:#ffd84a;color:var(--accent-ink);box-shadow:0 0 10px #ffd84a66}
.plConfirm .pill{padding:4px 9px;font-size:11.5px}.plConfirm .pill.on{border-color:var(--gold2);color:var(--gold2);background:#2b2618}
.plConfirm .mod{display:flex;gap:4px;align-items:center;margin-top:6px;opacity:.6}.plConfirm .mod.on{opacity:1}.plConfirm .mod input{width:60px;font:600 14px var(--font-body),system-ui,sans-serif;background:var(--field);color:var(--gold2);border:1px solid var(--line);border-radius:6px;padding:3px 6px;text-align:center}.plConfirm .mod button{padding:3px 9px}
`;
document.head.append(st);
const open = new Map(); // roll id or batch id -> { rolls, el, mode, hook }
let host = null;
let n = 0;

/** A private DM roll just landed in the log: ask what the players see. */
export function ask(roll, { batch = '', entry = null, add = null } = {}) {
  const key = batch || roll.id;
  const was = open.get(key);
  if (was) {
    was.rolls.push(roll);
    was.entries.push(entry);
    draw(was);
    return;
  }
  const hookFor = PL.revealHooks.map((fn) => fn(roll)).find(Boolean) || null;
  const box = { key, rolls: [roll], entries: [entry], mode: hookFor && hookFor.mode ? hookFor.mode : 'show', hook: batch ? null : hookFor, total: roll.total, add, n: n++ };
  open.set(key, box);
  if (!host) {
    host = document.createElement('div');
    host.id = 'plReveal';
    document.body.append(host);
  }
  dock(host); // the DM's decisions in one place, the newest on top
  box.el = document.createElement('div');
  box.el.className = 'plConfirm';
  box.el.addEventListener('click', (e) => click(box, e));
  box.el.addEventListener('input', (e) => {
    if (e.target.matches('input[type=number]')) {
      box.total = Math.round(+e.target.value || 0);
      box.mode = 'mod';
      draw(box, true);
    }
  });
  // another target: its own card and suggestion, and its player as the one it can be shown to
  box.el.addEventListener('change', (e) => {
    if (!e.target.matches('.tgtSel') || !box.hook || !box.hook.aimAt) return;
    box.hook.aimAt(e.target.value);
    if (box.mode === 'show' || box.mode === 'only') box.mode = box.hook.mode || 'show';
    draw(box);
  });
  host.append(box.el);
  draw(box);
  // the dnd plug-in's buttons may still be loading (remote play just started): look again for a few seconds
  if (!box.hook && !batch) {
    let tries = 0;
    const again = setInterval(() => {
      const h = open.get(key) === box && PL.revealHooks.map((fn) => fn(roll)).find(Boolean);
      if (h) {
        box.hook = h;
        if (h.mode) box.mode = h.mode;
        draw(box);
      }
      if (h || ++tries > 10 || open.get(key) !== box) clearInterval(again);
    }, 500);
  }
  if (PL.lab) labDecide(box);
}
/** The rolls still being decided, as plain data, and those of before a refresh of the page asked about again. */
PL.openReveals = () => [...open.values()].map(({ key, rolls, entries, mode, total }) => ({ key, rolls, entries, mode, total }));
export function askAgain(list) {
  for (const b of list) {
    if (open.has(b.key)) continue;
    for (const [i, roll] of b.rolls.entries()) ask(roll, { batch: b.rolls.length > 1 || b.key !== roll.id ? b.key : '', entry: b.entries[i] });
    const box = open.get(b.key);
    if (!box) continue;
    Object.assign(box, { total: b.total, mode: b.mode });
    draw(box);
  }
}
// the Lab's table decides by itself (every attack hits, damage is applied), once the dnd buttons are in
function labDecide(box, tries = 0) {
  setTimeout(() => {
    if (open.get(box.key) !== box) return;
    const r = box.rolls[0];
    const B = box.hook && box.hook.buttons;
    if (!B && (r.to || r.pend) && tries < 12) return labDecide(box, tries + 1);
    const v = B ? ['hit', 'apply'].find((k) => B.some((x) => x[1] === k)) || (B.find((x) => x[2]) || B[0])[1] : null;
    decide(box, 'show', v);
  }, 250);
}

function draw(box, keepInput = false) {
  const r = box.rolls[0];
  const many = box.rolls.length > 1;
  const H = box.hook;
  if (H) H.total = box.total;
  const modes = [['show', 'Show players'], ...(H && H.only ? [['only', `Show ${esc(H.only.nm)} only`]] : []), ['mod', 'Modify and show'], ['hide', 'Hide']];
  const changed = box.total !== r.total;
  const head = many
    ? `<h4>${esc(box.rolls.length)} rolls · ${esc(r.label.replace(/\s*\(.*$/, ''))}</h4><div class="rows">${box.rolls.map((x) => `<div><span>${esc(x.who.nm)}</span><b>${x.total}</b></div>`).join('')}</div>`
    : `<h4>${String(r.label).startsWith(r.who.nm + ':') ? '' : esc(r.who.nm) + ' · '}${esc(r.label)}: <b>${r.total}</b>${changed ? ` <span class="chg">→ ${box.total}</span>` : ''}</h4>`;
  const card = H && H.card ? `<div class="cfCard">${H.card}</div>` : '';
  const why = H && H.why ? `<div class="why">${H.why}</div>` : '';
  const pills = H && H.buttons
    ? `<div class="modes">${modes.filter(([k]) => !many || k !== 'mod').map(([k, l]) => `<button type="button" data-mode="${k}" class="pill${box.mode === k ? ' on' : ''}">${l}</button>`).join('')}</div>`
    : `<div class="modes">${modes.filter(([k]) => !many || k !== 'mod').map(([k, l]) => `<button type="button" data-go="${k}" class="${k === 'show' ? 'primary' : ''}">${l}</button>`).join('')}</div>`;
  const num = many ? '' : `<div class="mod${box.mode === 'mod' ? ' on' : ''}"><button type="button" data-d="-1" aria-label="One less">−</button><input type="number" value="${box.total}" aria-label="The total players see"><button type="button" data-d="1" aria-label="One more">+</button>${H && H.buttons ? '' : '<button type="button" data-go="mod" class="primary">Show</button>'}</div>`;
  const act = H && H.buttons ? `<div class="acts">${H.buttons.map(([l, k, sug]) => `<button type="button" data-v="${k}" class="${sug ? 'sug' : ''}" title="${sug ? 'Suggested from the numbers — any of them works' : ''}">${l}</button>`).join('')}</div>` : '';
  if (keepInput && box.el.querySelector('input')) {
    const h = box.el.querySelector('h4');
    if (h) h.outerHTML = head;
    for (const b of box.el.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === box.mode);
    box.el.querySelector('.mod').classList.toggle('on', box.mode === 'mod');
    // the suggestion goes by the changed total
    for (const [cls, html] of [['why', why], ['acts', act]]) {
      const was = box.el.querySelector(`.${cls}`);
      if (was && html) was.outerHTML = html;
    }
    return;
  }
  box.el.innerHTML = `<button type="button" class="x" data-go="later" title="Decide later (it stays private)" aria-label="Close">×</button>${head}<span class="onlyYou">Only you can see it</span>${card}${why}${pills}${num}${act}`;
}

function click(box, e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.d) {
    box.total += +b.dataset.d;
    box.mode = 'mod';
    const inp = box.el.querySelector('input[type=number]');
    if (inp) inp.value = box.total;
    draw(box, true);
    return;
  }
  if (b.dataset.mode) {
    box.mode = b.dataset.mode;
    draw(box, true);
    return;
  }
  if (b.dataset.go === 'later') return close(box, 'later');
  if (b.dataset.go) return decide(box, b.dataset.go, null);
  if (b.dataset.v) return decide(box, box.mode, b.dataset.v);
}

/** The DM decided: what players see (mode) and, for a roll with a target, the verdict (v). */
function decide(box, mode, v) {
  for (const [i, r] of box.rolls.entries()) {
    const shown = mode === 'mod' && i === 0 ? forceTotal(r, box.total) : r;
    if (mode === 'show' || mode === 'mod') send(r, shown, null);
    if (mode === 'only' && box.hook && box.hook.only) send(r, shown, box.hook.only.id);
    logIt(r, box.entries[i], mode, shown);
  }
  if (mode === 'only' && !(net.RS && net.RS.pl)) mode = 'show';
  if (box.hook && v && box.hook.choose) box.hook.choose(v, mode, mode === 'mod' ? box.total : box.rolls[0].total);
  close(box, mode === 'hide' ? 'hide' : v || 'show');
}
function send(r, shown, onlyTo) {
  const r2 = strip(shown);
  if (!onlyTo) toPlayers({ t: 'reveal', r: r2 });
  else if (net.RS && net.rsTo) for (const p of net.RS.pl.values()) if (p.on && p.tok === onlyTo) toPlayer(p, { t: 'reveal', r: r2 });
}
// what players may see of a roll (no DM-only fields)
const strip = (r) => ({ id: r.id, who: r.who, dice: r.dice, res: r.res, label: r.label, bonus: r.bonus, keep: r.keep, drop: r.drop, ...(Array.isArray(r.ds) ? { ds: r.ds } : {}), natural: r.natural, total: r.total, g: r.g || '',
  ...(r.to ? { to: r.to } : {}), ...(r.fx ? { fx: r.fx } : {}) });
function logIt(r, entry, mode, shown) {
  if (!PL.dm) return;
  const words = mode === 'hide' ? ' (hidden)' : mode === 'mod' ? ` · shown as ${shown.total} (DM’s change ${shown.total - r.total >= 0 ? '+' : ''}${shown.total - r.total})` : ' · shown';
  if (entry) {
    entry.text = [...entry.text.slice(0, 3).map((p) => p.slice()), [words]];
    PL.dm.addLog({ ...entry, secret: true });
  }
  if (mode !== 'hide') {
    // the players' log gets only what they were shown (the DM's keeps the true roll and the change)
    const e = PL.dm.logEntry({
      kind: /attack/i.test(r.label) ? 'attack' : 'roll', who: r.who, text: [[r.who.nm, 1], [' rolled '], [r.label]],
      roll: { dice: shown.dice, res: shown.res, drop: shown.drop, ...(Array.isArray(shown.ds) ? { ds: shown.ds } : {}), bonus: shown.bonus }, res: shown.total,
    });
    if (mode === 'only' && onlyTo(r)) for (const p of net.RS.pl.values()) {
      if (p.on && p.tok === onlyTo(r)) toPlayer(p, { t: 'log', add: [e] });
    } else toPlayers({ t: 'log', add: [e] });
  }
}
const onlyTo = (r) => {
  const box = [...open.values()].find((b) => b.rolls.includes(r));
  return box && box.hook && box.hook.only ? box.hook.only.id : '';
};
function close(box, why) {
  open.delete(box.key);
  box.el.remove();
  if (why !== 'later') for (const r of box.rolls) release(r.id, why === 'hide' ? 'hide' : why === 'show' || why === 'mod' || why === 'only' ? 'show' : why);
  else for (const r of box.rolls) release(r.id, '');
}

/** Another roll changes one that is still being decided (Cutting Words' die comes off it): its total, as everyone will see it. */
PL.addToOpen = (id, by) => {
  const box = open.get(id);
  if (!box) return false;
  const r = box.rolls[0];
  const bonus = [...(r.bonus || [])];
  const last = bonus.length > 5 ? bonus.pop() : null; // six is the most a roll carries
  bonus.push({ v: by.total + (last ? last.v : 0), k: String(by.label).slice(0, 30) });
  Object.assign(r, { bonus, total: r.total + by.total });
  box.total += by.total;
  draw(box);
  return true;
};
/** draw the open pop-ups again (their target changed: Shield's +5 AC, hit points, a condition). */
export function revealRefresh() {
  for (const box of open.values()) if (box.hook && !box.el.querySelector('input:focus, select:focus')) draw(box);
}
