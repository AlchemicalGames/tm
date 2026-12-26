// @ts-check
// a monster's Multiattack (moved out of bar-flow.js so a joined player never downloads it). Only the DM table
// plays monsters: dm-play.js hands it to the Action bar through setDmApi.
import { ui, library } from '../table-api.js';
import { loadLive } from '../play/index.js';
import { B, BAR, DM } from './bar-state.js';
import { use, roll, log, logUse, showNext } from './bar-flow.js';
import { chooseSlot } from './bar-more.js';
import { riderSave, woundGrows } from './dm-riders.js';
import { chargeButton } from './dm-mon-traits.js';
import { extraButtons } from './dm-mon-hits.js';
import { headsNow } from './dm-heads.js';
import { noticed } from './dm-hidden.js';
import { kindOf } from './creature-facts.js';
import { isKind } from '../../rules/mon-fx.js';
import { idOf } from '../../rules/monsters.js';
import { slowedDown } from '../../rules/effects.js';
import { rollDie } from '../../core/random.js';
import { esc } from '../../ui/html.js';

// Multiattack (item 19 step 4): the attacks it names, one after another, without using up the Action first
export function multiattack(A, t) {
  // "can use its Frightful Presence" — offered first; the attacks follow once its area is placed
  const pre = t.pre && A.aslots.a.find((y) => y.n === t.pre);
  if (pre) return showNext(A, `${esc(t.n)}: ${esc(pre.n)} first?`, [[`${pre.n}, then attack`, true, () => {
    B.queue = [() => choose(A, t)];
    use(A, { ...pre, free: 1 }, 'a');
  }], ['Just the attacks', false, () => choose(A, t)]]);
  choose(A, t);
}
// "two longsword attacks or two longbow attacks": the DM picks one set
const say = (c) => c.map((x) => (x.times > 1 ? `${x.n} ×${x.times}` : x.n)).join(', ');
function choose(A, t) {
  if (!t.opts || t.opts.length < 2) return attacks(A, t);
  showNext(A, `${esc(t.n)}: which attacks?`, t.opts.map((c, i) => [esc(say(c)), !i, () => attacks(A, { ...t, chain: c })]));
}
async function attacks(A, t) {
  const chain = [];
  for (const c of t.chain) {
    let times = c.times;
    // the violet fungus's 1d4 touches are rolled; the hydra bites once per head (its counter, dm-heads.js)
    if (c.die) {
      const r = await roll(A, { dice: Array(c.dn || 1).fill(c.die), bonus: [], label: `${t.n}: how many ${c.n} attacks` });
      times = r ? Math.max(1, r.total) : 1;
    }
    if (c.heads) times = headsNow(A.t) || (A.st.sh.rs.heads ? 0 : c.times);
    chain.push({ n: c.n, times });
  }
  const aslots = [];
  for (const c of chain) {
    const x = A.aslots.a.find((y) => y.n === c.n);
    if (x) for (let i = 0; i < c.times; i++) aslots.push(x);
  }
  if (!aslots.length) return log(A, t, null, true);
  if (slowedDown(A.t) && aslots.length > 1) {
    aslots.length = 1;
    ui.toast(`${A.t.nm || 'It'} is slowed: one attack this turn.`, true);
  }
  const total = aslots.length;
  B.queue = aslots.slice(1).map((x) => () => use(A, { ...x, chainAtk: total }, 'a'));
  // "…and, if it can, uses its Blinding Spittle": offered once the attacks are done
  const post = t.post && A.aslots.a.find((y) => y.n === t.post);
  if (post) B.queue.push(() => showNext(A, `${esc(t.n)}: ${esc(post.n)} too?`, [[esc(post.n), true, () => use(A, { ...post, free: 1 }, 'a')], ['Done', false, () => {}]]));
  logUse(A, `Multiattack (${chain.map((c) => (c.times > 1 ? `${c.n} ×${c.times}` : c.n)).join(', ')})`);
  use(A, { ...aslots[0], chainAtk: total }, 'a');
}
/** A monster's other damage ("with two hands", "while enlarged", a swarm at half its hit points) as buttons. */
export function altButtons(A, t, btns, crit, hit, tgt = null, sneak = '') {
  chargeButton(A, t, tgt, btns, crit, hit, (y) => use(A, { ...y, atk: 0 }, 'b'));
  extraButtons(A, t, tgt, btns, crit, hit, sneak);
  for (const alt of t.alts || []) {
    const parts = t.parts.map((p, i) => (i === alt.i ? alt.part : p));
    const d2 = { dice: parts.flatMap((p) => p.dice), bonus: parts.reduce((s, p) => s + p.bonus, 0), type: parts[0].type, parts };
    const sug = /half of its hit points/i.test(alt.when) && A.t.hpMax > 0 && A.t.hp <= A.t.hpMax / 2;
    if (sug) btns[0][1] = false;
    btns.push([`${crit ? 'Critical, ' : ''}${esc(alt.when.replace(/ to make a melee attack/i, ''))}`, sug, () => hit({ ...t, n: `${t.n} (${alt.when})`.slice(0, 60) }, d2)]);
  }
}

/**
 * An action that is one of several things: another of its actions (a legendary "Tentacle Attack or Fling": the DM picks),
 * a save the DM picks (a sphinx's roars), or rays rolled at random (a beholder's eyes), each aimed in turn.
 */
export function pickOne(A, t, tab) {
  const ask = (L) => (L.length === 1 ? L[0][1]() : showNext(A, `${esc(t.n)}:`, [...L.map(([n, go], i) => [esc(n), !i, go]), ['Cancel', false, () => {}]]));
  if (t.refs) {
    const own = t.refs.map((n) => [...A.aslots.a, ...A.aslots.b].find((y) => y.n === n)).filter(Boolean);
    const go = (y) => use(A, { ...y, id: t.id, cost: { ...y.cost, ...t.cost }, lgCost: t.lgCost, free: t.free }, tab);
    return own.length ? ask(own.map((y) => [y.n, () => go(y)])) : use(A, { ...t, refs: null }, tab);
  }
  const one = (p) => ({ ...t, picks: null, rays: 0, n: `${t.n.replace(/\s*\(.*\)$/, '')}: ${p.n}`, rider: p.rider, ...(t.area ? { save: p.rider.a, dc: p.rider.dc } : {}) });
  if (!t.rays) return ask(t.picks.map((p) => [p.n, () => use(A, one(p), tab)]));
  return rays(A, t, tab, one);
}
async function rays(A, t, tab, one) {
  const N = t.picks.length;
  const n = Math.min(t.rays, N);
  const r = [4, 6, 8, 10, 12].includes(N) ? await roll(A, { dice: Array(n).fill(N), bonus: [], label: `${t.n}: which rays` }) : null;
  const got = new Set();
  for (const v of (r && r.res) || []) got.add(v - 1);
  while (got.size < n) got.add(rollDie(N) - 1); // repeats are rolled again
  const L = [...got].map((i) => t.picks[i]);
  if (L.length > 1) ui.toast(`${t.n}: ${L.map((p) => p.n).join(', ')}`, true);
  // paid once, with the first; the others follow as each one's target is picked
  B.queue = L.slice(1).map((p) => () => use(A, { ...one(p), cost: null, free: 1 }, tab));
  use(A, one(L[0]), tab);
}
/** A monster casts with any of its slots of that level or higher (higher when it upcasts or the level is spent). True when it asked. */
export function msSlot(A, t, tab) {
  const ms = t.cost && /^ms(\d)$/.exec(Object.keys(t.cost)[0] || '');
  if (!ms) return false;
  const P = BAR.payInfo(A);
  const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((L) => L >= +ms[1] && (P.max['ms' + L] || 0) > (P.res['ms' + L] || 0));
  if (!(levels.length && (levels[0] > +ms[1] || (levels.length > 1 && t.info && t.info.up)))) return false;
  const { ['ms' + ms[1]]: _, ...more } = t.cost; // (a legendary action's cost comes too)
  chooseSlot(A, t, levels, (L) => use(A, { ...t, cost: { ['ms' + L]: 1, ...more } }, tab, L));
  return true;
}

// moved from bar-flow.js (the DM table only), reached through DM.saveFor
export function startSaveFor(A, t, tgt, a, rider) {
  if (!DM.startSave || woundGrows(A.t, t, tgt, rider)) return;
  if (rider && rider.not && isKind(rider.not, kindOf(tgt))) { // a ghoul's claws and an elf
    log(A, { ann: `${t.n}: no save for ${tgt.nm || 'it'} (not ${rider.not})`, n: t.n }, null, true);
    return void ui.toast(`${t.n} only hurts ${tgt.nm || 'it'}: no effect on ${rider.not}.`, true);
  }
  const sid = DM.startSave({ dc: t.dc || 0, cond: t.cond || '', ...(rider ? riderSave(A.t, t, rider) : {}), a, targets: [tgt.id], why: `${A.t.nm || 'Monster'}: ${t.n}`, from: A.t.id });
  noticed(A.t, t.n);
  const dmg = rider && rider.dmg && rider.dmg[0];
  if (sid && DM.saveFx) DM.saveFx(A.t, [tgt], { anim: t.anim, rid: sid, dmg: dmg ? dmg.type || 'other' : '', hold: !!dmg, half: !!(rider && rider.half) });
}

// moved from bar-flow.js; a monster's turn starts (the DM table): Recharge 5–6 rolled for anything spent (item 19 step 4)
export async function turnStarted(t, ms) {
  const m = t.mon && library.srd && library.srd.m[t.mon];
  if (!m || !DM.logUse) return;
  for (const [n] of [...(m.ac2 || []), ...(m.tr || [])]) {
    const lo = +((/recharge (\d)/i.exec(n) || [0, 0])[1]);
    const id = 'rc' + idOf(n);
    if (!lo || !(ms.rs[id] > 0)) continue;
    const live = await loadLive();
    const r = live.dm.dmRoll({ dice: [6], bonus: [], label: `${n.replace(/\s*\(.*\)$/, '')}: recharge (${lo}–6)`, who: t.id, secret: true });
    if (r && r.total >= lo) {
      ms.rs[id] = 0;
      ui.toast(`${t.nm || 'Monster'}: ${n.replace(/\s*\(.*\)$/, '')} recharged (${r.total}).`, true);
    }
  }
  BAR.redraw();
}
