// @ts-check
// What a cast does at once on the DM table, besides saves, damage and markers: moving there without crossing the ground
// between (Misty Step), bringing back the dying and the dead, and what goes by the hit points a creature has left (Sleep,
// Divine Word, Power Word Kill). castFor (dm-acts.js) says when. Rules help, never enforce: the token menu undoes any of it.
import { game, board, camera, ui } from '../table-api.js';
import { loadLive, whoOf, dock, seenByPlayers } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { squaresOf } from '../../rules/effects.js';
import { damage, log } from './dm.js';
import { factsOf, monOf } from './creature-facts.js';
import { spotsBy } from './dm-spots.js';
import { askDead } from './dm-death.js';
import { startAim } from './aim.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: setCond, healTok, concTag */
let api = {};
export const castStart = (a) => (api = a);
const unseen = (t) => !seenByPlayers(t);
const has = (t, c) => (t.cond || []).includes(c);

// ---- moving at once
/** The middle of the space a creature of its size takes there. */
const settle = (t, v) => ((Math.round(t.sz || 1) % 2 ? Math.floor(v / CELL) + 0.5 : Math.round(v / CELL)) * CELL);
/** It is there: no ground crossed, no speed used, no opportunity attacks (`tp`: dm.js tick takes it off once it has seen the move). */
export function jump(t, x, y, how = 'teleports') {
  let to = { ...t, x: settle(t, x), y: settle(t, y) };
  const taken = new Set(board.V.tokens.filter((o) => o !== t && o.lv === t.lv && !has(o, 'dead')).flatMap((o) => squaresOf(o, CELL)));
  if (squaresOf(to, CELL).some((k) => taken.has(k))) { // somebody stands there: the nearest free space
    const free = spotsBy(to, 1)[0];
    if (free) to = { ...to, x: free[0], y: free[1] };
  }
  const ft = Math.round(Math.max(Math.abs(to.x - t.x), Math.abs(to.y - t.y)) / CELL) * 5;
  let held = false;
  for (const o of [t, ...board.V.tokens.filter((q) => q.gb === t.id)]) if (o.gb && has(o, 'grappled')) { // out of the grapple's reach
    api.setCond(o, 'grappled', 0, null);
    delete o.gb;
    held = true;
  }
  Object.assign(t, { x: to.x, y: to.y, tp: 1 });
  log(t, [[t.nm || 'Someone', 1], [` ${how} ${ft} ft`], ...(held ? [[' (the grapple ends)']] : [])], unseen(t));
  game.tokChanged();
  camera.draw();
}
/** Two creatures change places. */
function swap(a, b) {
  const at = { x: a.x, y: a.y };
  Object.assign(a, { x: b.x, y: b.y, tp: 1 });
  Object.assign(b, { ...at, tp: 1 });
  log(a, [[a.nm || 'Someone', 1], [' changes places with '], [b.nm || 'someone', 1]], unseen(a));
  game.tokChanged();
  camera.draw();
}
/** A spell or ability that moves its user: to the spot picked, beside the creature picked, or into its place. */
export function teleport(me, T, d, tgt) {
  if (tgt && T.who === 'self or swap' && tgt !== me) return swap(me, tgt);
  const at = Number.isFinite(d.x) && Number.isFinite(d.y) ? d : tgt;
  if (!at) return void ui.toast(`${me.nm || 'It'} teleports up to ${T.ft} ft: drag the token there.`, true);
  jump(me, at.x, at.y);
}
/** One that sends somebody else (Scatter): the DM clicks where each of them lands. */
export function sendOff(x, T, sp) {
  const el = document.createElement('div');
  el.className = 'round dnBk dnSend';
  el.innerHTML = `<h4>${esc(sp)}: ${esc(x.nm || 'someone')}</h4><div class="sub">Sent up to ${T.ft} ft to a free space the caster picks.</div><div class="row"><button class="primary" data-k="go" title="Then click the space on the map">Pick the space</button><button data-k="x" title="It stays where it is">Skip</button></div>`;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    if (b.dataset.k === 'x') return void el.remove();
    startAim({ from: x, aslot: { n: `${sp}: ${x.nm || 'someone'}`, aim: 'point', rng: T.ft, k: 'spell' }, colour: '#5aa9ff', title: '', isFoe: () => false, label: () => '', cancel: () => {},
      pick: (p) => {
        el.remove();
        jump(x, p.t ? p.t.x : p.x, p.t ? p.t.y : p.y, 'is sent');
      } });
  });
  dock(el);
}

// ---- back from the dead, or stable at 0 hit points
/** `how` 'return to life' (1 HP, or all of them when `full`) or 'stabilise'. */
export function bringBack(targets, { how, full = 0 }, me, sp) {
  const up = how !== 'stabilise';
  for (const x of targets) {
    if (!up && (x.k !== 'p' || (x.hp || 0) > 0)) { // (a monster at 0 HP is dead: the DM's call)
      ui.toast(`${x.nm || 'They'} isn’t dying.`, true);
      continue;
    }
    if (!up && has(x, 'dead')) {
      ui.toast(`${x.nm || 'They'} is dead: ${sp} only helps the dying.`, true);
      continue;
    }
    if (up && (x.hp || 0) > 0 && !has(x, 'dead')) {
      ui.toast(`${x.nm || 'They'} isn’t dead.`, true);
      continue;
    }
    const gone = up ? ['dead', 'unconscious', 'noheal'] : ['dead'];
    game.dispatch({ type: 'setStats', tokenId: x.id, stats: { cond: (x.cond || []).filter((k) => !gone.includes(k)), sh: { ...(x.sh || {}), ds: up ? [0, 0] : [3, 0] } } });
    if (up) {
      const hp = full ? Math.max(1, x.hpMax || 1) : 1;
      if (x.k === 'p') api.healTok(x, Math.max(1, hp - (x.hp || 0)), me, { spell: sp, exact: true });
      else game.tokSetHp(x, Math.max(hp, x.hp || 0));
    }
    log(x, [[x.nm || 'Someone', 1], [up ? (full ? ' is back with all their hit points' : ' is back with 1 HP') : ' is stable']], unseen(x));
  }
  game.tokChanged();
}

// ---- by the hit points it has left
/** Down to 0 hit points at once. `dead`: the spell says it dies, so for a character the DM is asked. Death Ward undoes it. */
export function slay(x, me, sp, dead = false) {
  if (has(x, 'dward')) {
    api.setCond(x, 'dward', 0, null);
    log(x, [[x.nm || 'Someone', 1], [' is saved by Death Ward']], unseen(x));
  } else if (x.k === 'p') {
    if (x.hp > 0) damage(x, x.hp + (x.thp || 0), { who: whoOf(me.id), label: sp });
    if (dead) askDead(x, { title: sp, why: 'The spell kills outright: no death saves.', how: sp });
  } else game.tokSetHp(x, 0);
}
/** The first limit it is under (they come lowest first): dead, or its conditions. */
export function underLimit(x, limits, { me, sp }) {
  const hp = x.hp || 0;
  const L = limits.find((l) => hp <= l.below);
  if (!L) return void log(x, [[x.nm || 'Someone', 1], [` has too many hit points for ${sp}`]], true);
  if (!L.cond) return slay(x, me, sp, true);
  for (const c of L.cond) api.setCond(x, c, 1, me, L.dur || 0);
}
/** Is it one of those a pool of hit points passes over? A condition it has, its kind, or "immune to …". */
function passedOver(x, not) {
  const kind = String((monOf(x) || {}).t || '').toLowerCase();
  const F = factsOf(x);
  return (not || []).some((w) => (/^immune to /.test(w) ? F.immune.includes(w.slice(10)) : has(x, w) || kind.includes(w)));
}
/** A condition with no save. `cast.I.pool`: hit points of creatures, the weakest first (Sleep). */
export async function noSave(cast, targets, land) {
  const { me, sp, I, slot } = cast;
  if (I.under) for (const x of targets) underLimit(x, I.under.filter((l) => l.on === 'always'), cast);
  if (!I.cond) return;
  let who = targets;
  if (I.pool) {
    const live = await loadLive();
    const dice = [...I.pool.dice, ...Array(Math.max(0, slot - (I.lvl || 1))).fill(I.pool.up).flat()];
    const r = live.dm.dmRoll({ dice, bonus: [], label: `${sp}: hit points affected`.slice(0, 80), who: me.id, secret: true });
    let pool = r ? r.total : 0;
    who = [];
    for (const x of targets.filter((y) => y.id !== me.id && !passedOver(y, I.pool.not)).sort((a, b) => (a.hp || 0) - (b.hp || 0))) {
      if ((x.hp || 0) > pool) break;
      pool -= x.hp || 0;
      who.push(x);
    }
  }
  for (const x of who) {
    if (I.cond === 'dead') slay(x, me, sp, true);
    else if (land(x) && I.wakes) x.wk = I.cond; // any damage ends it
  }
}
