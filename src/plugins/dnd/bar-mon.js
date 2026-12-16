// TM1.0.6: a monster's Multiattack (moved out of bar-flow.js so a joined player never downloads it). Only the DM table
// plays monsters: dm-play.js hands it to the Action bar through setDmApi.
import { TABLE } from '../table-api.js';
import { loadLive } from '../play/index.js';
import { B, BAR, DM } from './bar-state.js';
import { use, roll, log, logUse, showNext } from './bar-flow.js';
import { chooseSlot } from './bar-more.js';
import { esc } from '../../ui/html.js';

// Multiattack (item 19 step 4): the attacks it names, one after another, without using up the Action first
export function multiattack(A, t) {
  // TM1.0.6 (N14): "can use its Frightful Presence" — offered first; the attacks follow once its area is placed
  const pre = t.pre && A.aslots.a.find((y) => y.n === t.pre);
  if (pre) return showNext(A, `${esc(t.n)}: ${esc(pre.n)} first?`, [[`${pre.n}, then attack`, true, () => {
    B.queue = [() => choose(A, t)];
    use(A, { ...pre, free: 1 }, 'a');
  }], ['Just the attacks', false, () => choose(A, t)]]);
  choose(A, t);
}
// TM1.10.1 (S19): "two longsword attacks or two longbow attacks": the DM picks one set
const say = (c) => c.map((x) => (x.times > 1 ? `${x.n} ×${x.times}` : x.n)).join(', ');
function choose(A, t) {
  if (!t.opts || t.opts.length < 2) return attacks(A, t);
  showNext(A, `${esc(t.n)}: which attacks?`, t.opts.map((c, i) => [esc(say(c)), !i, () => attacks(A, { ...t, chain: c })]));
}
async function attacks(A, t) {
  const chain = [];
  for (const c of t.chain) {
    let times = c.times;
    // TM1.0.6 (C12): the violet fungus's 1d4 touches are rolled; the hydra bites once per head (5 unless the DM set them)
    if (c.die) {
      const r = await roll(A, { dice: Array(c.dn || 1).fill(c.die), bonus: [], label: `${t.n}: how many ${c.n} attacks` });
      times = r ? Math.max(1, r.total) : 1;
    }
    if (c.heads) times = Math.max(1, Math.min(12, A.t.heads || c.times));
    chain.push({ n: c.n, times });
  }
  const aslots = [];
  for (const c of chain) {
    const x = A.aslots.a.find((y) => y.n === c.n);
    if (x) for (let i = 0; i < c.times; i++) aslots.push(x);
  }
  if (!aslots.length) return log(A, t, null, true);
  const total = aslots.length;
  B.queue = aslots.slice(1).map((x) => () => use(A, { ...x, chainAtk: total }, 'a'));
  // TM1.10.1 (S19): "…and, if it can, uses its Blinding Spittle": offered once the attacks are done
  const post = t.post && A.aslots.a.find((y) => y.n === t.post);
  if (post) B.queue.push(() => showNext(A, `${esc(t.n)}: ${esc(post.n)} too?`, [[esc(post.n), true, () => use(A, { ...post, free: 1 }, 'a')], ['Done', false, () => {}]]));
  logUse(A, `Multiattack (${chain.map((c) => (c.times > 1 ? `${c.n} ×${c.times}` : c.n)).join(', ')})`);
  use(A, { ...aslots[0], chainAtk: total }, 'a');
}
/** TM1.0.6 (C8): a monster's other damage ("with two hands", "while enlarged", a swarm at half its hit points) as buttons. */
export function altButtons(A, t, btns, crit, hit) {
  for (const alt of t.alts) {
    const parts = t.parts.map((p, i) => (i === alt.i ? alt.part : p));
    const d2 = { dice: parts.flatMap((p) => p.dice), bonus: parts.reduce((s, p) => s + p.bonus, 0), type: parts[0].type, parts };
    const sug = /half of its hit points/i.test(alt.when) && A.t.hpMax > 0 && A.t.hp <= A.t.hpMax / 2;
    if (sug) btns[0][1] = false;
    btns.push([`${crit ? 'Critical, ' : ''}${esc(alt.when.replace(/ to make a melee attack/i, ''))}`, sug, () => hit({ ...t, n: `${t.n} (${alt.when})`.slice(0, 60) }, d2)]);
  }
}

/** TM1.10.1 (S19): a monster casts with any of its slots of that level or higher (higher when it upcasts or the level is spent). True when it asked. */
export function msSlot(A, t, tab) {
  const ms = t.cost && /^ms(\d)$/.exec(Object.keys(t.cost)[0] || '');
  if (!ms) return false;
  const P = BAR.payInfo(A);
  const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((L) => L >= +ms[1] && (P.max['ms' + L] || 0) > (P.res['ms' + L] || 0));
  if (!(levels.length && (levels[0] > +ms[1] || (levels.length > 1 && t.info && t.info.up)))) return false;
  chooseSlot(A, t, levels, (L) => use(A, { ...t, cost: { ['ms' + L]: 1 } }, tab, L));
  return true;
}

// TM1.10.1: moved from bar-flow.js (the DM table only), reached through DM.saveFor
export function startSaveFor(A, t, tgt, a, rider) {
  if (!DM.startSave) return;
  const sid = DM.startSave({
    targets: [tgt.id], a, dc: rider ? rider.dc : t.dc || 0, why: `${A.t.nm || 'Monster'}: ${t.n}`, cond: rider ? rider.cond : t.cond || '', dur: rider ? (rider.cond === 'prone' ? 0 : rider.cdur || rider.dur || 0) : 0,
    dmg: rider && rider.dmg && rider.dmg.length ? rider.dmg : null, half: rider ? rider.half : false, from: A.t.id, at0: (rider && rider.at0) || '', repeat: (rider && rider.rep) || false,
    also: (rider && rider.also) || null, onFail: rider && rider.fx && DM.onFail ? (tok) => DM.onFail(A.t, t, tok, rider) : null, // TM1.10.1 (S4)
  });
  const dmg = rider && rider.dmg && rider.dmg[0];
  if (sid && DM.saveFx) DM.saveFx(A.t, [tgt], { anim: t.anim, rid: sid, dmg: dmg ? dmg.type || 'other' : '', hold: !!dmg, half: !!(rider && rider.half) }); // TM1.10.1 (S6)
}

// TM1.10.1: moved from bar-flow.js; a monster's turn starts (the DM table): Recharge 5–6 rolled for anything spent (item 19 step 4)
export async function turnStarted(t, ms) {
  const m = t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon];
  if (!m || !DM.logUse) return;
  for (const [n] of m.ac2 || []) {
    const lo = +((/recharge (\d)/i.exec(n) || [0, 0])[1]);
    const id = 'rc' + n.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '').slice(0, 6);
    if (!lo || !(ms.rs[id] > 0)) continue;
    const live = await loadLive();
    const r = live.dm.dmRoll({ dice: [6], bonus: [], label: `${n.replace(/\s*\(.*\)$/, '')}: recharge (${lo}–6)`, who: t.id, secret: true });
    if (r && r.total >= lo) {
      ms.rs[id] = 0;
      TABLE.toast(`${t.nm || 'Monster'}: ${n.replace(/\s*\(.*\)$/, '')} recharged (${r.total}).`, true);
    }
  }
  BAR.redraw();
}
