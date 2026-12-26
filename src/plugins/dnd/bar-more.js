// @ts-check
// More of what a click does (bar-flow.js was getting long): placing a spell's or a monster's area (players with
// the remote spell tool — self-origin cubes start at the caster now — and the DM with his own placement, both with a
// range ring and an out-of-range warning: item 19 steps 1 and 4), several targets (Magic Missile's darts, Scorching
// Ray's rays, Bless, Bane, Aid, Mass Healing Word: step 3), which slot to cast with (step 6), contested checks (grapple,
// shove, escape: item 18), Lay on Hands and potions (item 22). Preserve Life, Metamagic, getting spell slots
// back (Arcane Recovery, Natural Recovery, Eldritch Master) and Flexible Casting.
import { creatures } from './creatures.js';
import { PL } from '../play/index.js';
import { game, board, camera, net, ui, library } from '../table-api.js';
import { KINDS, resourcesOf } from '../../rules/actions.js';
import { mod, slotsLeft } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { areaAt, stepAt, scaledDamage, scaledHeal, targetsAt, presetOf } from '../../rules/targeting.js';
import { diceText } from '../../rules/blocks/dice.js';
import { fxFullHeal } from '../../rules/blocks/fx.js';
import { betterEscape, gapFt, sizeWarning, squaresOf } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { startAim, startArea, startChoose } from './aim.js';
import { ammo } from './bar-items.js';
import { answerTo } from './reactions.js';
import './action-bar.js'; // (loaded already wherever this is: keeps the bar's files in one chunk for players, not two)
import { B, DM, BAR, nm, ORD, typeOf } from './bar-state.js';
import { casterLevel, countered, roll, withMods, act, use, isFoe, cast, heal, aid, cond, darts, saveNext, selfEffects, showNext, hideNext, spend, log, nextQueued } from './bar-flow.js';
import { esc } from '../../ui/html.js';

/**
 * The target is under Sanctuary: whoever goes for it makes a Wisdom save first (the DM's table asks for it and judges it), or
 * picks another target. Nothing is stopped: the attack goes on when the player or the DM says so.
 */
export function sanctuary(A, t, tab, pick, extra) {
  const go = () => act(A, t, tab, pick, { ...extra, sanct: 1 });
  const other = ['Another target', false, () => startAim({ from: A.t, aslot: t, colour: KINDS[t.k].c, title: '', isFoe: (x) => x !== pick.t && (A.kind === 'pc') === (x.k !== 'p'), label: () => '',
    pick: (p) => act(A, t, tab, p, { ...extra, label: '' }), cancel: () => {} })];
  showNext(A, `<b>${esc(nm(pick.t))}</b> is under Sanctuary: a Wisdom save, or pick another target`, [
    ['Roll the save', true, () => {
      if (B.role === 'player') B.toDm({ t: 'act', k: 'sanct', to: pick.t.id });
      else if (DM.sanctSave) DM.sanctSave(A.t, pick.t);
      showNext(A, `Sanctuary: if the save succeeds, go on with ${esc(t.n)}`, [['It succeeded', true, go], other]);
    }],
    ['No save needed', false, go],
    other,
  ]);
}

const SKILL = { athletics: 'Athletics', acrobatics: 'Acrobatics' };
const sid = () => 'c' + Math.random().toString(36).slice(2, 9);

/** Which slot? (more than one level free and the spell does more cast higher) */
export function chooseSlot(A, t, levels, then) {
  if (PL.lab) return then(levels[0]); // the Lab casts with the lowest free slot, without asking
  const I = t.info || {};
  const what = (L) => {
    const d = I.dmg ? scaledDamage(I, L, casterLevel(A, t)) : null;
    const h = I.heal ? scaledHeal(I, L, A.c) : null;
    const n = targetsAt(I, L);
    if (I.makes) return `raises ${stepAt(I.makes, L)}`;
    if (I.up && I.up.area) return `${areaAt(I, L)} ft`;
    const w = I.again && I.again.wpn;
    if (w && w.n) return `${stepAt(w.n, L)}${w.dice.replace(/^1/, '')}`;
    const amount = (x) => [diceText(x.dice).replace(/\+/g, ' + '), x.bonus || ''].filter(Boolean).join(' + ');
    return d ? `${amount(d)}${d.darts > 1 ? ` ×${d.darts}` : ''}` : h ? `heals ${amount(h)}` : n > 1 ? `${n} targets` : '';
  };
  showNext(A, `${esc(t.n)}: cast with which slot?`, levels.map((L, i) => [`${ORD[L]}${what(L) ? ` (${what(L)})` : ''}`, i === 0, () => then(L)]).concat([['Cancel', false, () => {}]]));
}

// ---- areas
/** Place an area: the player's spell tool, or the DM's own placement; then its save, damage or healing. */
export function placeArea(A, t, tab, slot, placed = []) {
  const a = t.area || { sh: 'sphere', ft: 20, w: 5, from: 'point' };
  const type = typeOf(t.dmgText || (t.parts && t.parts[0] && t.parts[0].type) || (t.info && t.info.dmg && t.info.dmg.type) || '');
  const preset = presetOf(t.n, B.presets); // Black Tentacles keeps its art
  const shape = { nm: String(t.n).slice(0, 40), sh: a.sh === 'cylinder' ? 'sphere' : a.sh === 'cube' && a.from !== 'self' ? 'square' : a.sh, ft: a.ft + ((t.info && t.info.area && areaAt(t.info, slot) - t.info.area.ft) || 0), w: a.w || 5, dmg: preset ? preset.dmg : type, fx: preset ? preset.fx : null, self: a.from === 'self' && a.sh !== 'emanation', ...(a.sh === 'line' && a.from === 'point' ? { free: 1 } : {}) }; // free: a wall starts at a spot of its own
  // several areas in one cast (Meteor Swarm's four): placed one after another, then one roll and one save for all of them
  const all = (t.info && t.info.area && !PL.lab && t.info.area.n) || 1;
  const put = [...placed];
  const done = (tplId) => {
    put.push(tplId);
    if (put.length >= all) return afterArea(A, t, tab, slot, put);
    showNext(A, `${esc(t.n)}: ${put.length} of ${all} placed`, [['Place the next', true, () => placeArea(A, t, tab, slot, put)], ['Cast', false, () => afterArea(A, t, tab, slot, put)]]);
  };
  if (B.role === 'dm') {
    startArea({ from: t.pxFrom ? { ...A.t, sz: 1, x: t.pxFrom.x, y: t.pxFrom.y } : A.t, shape, rng: t.info ? t.info.rng : t.rng || 0, title: A.t.nm || '', colour: '#5aa9ff',
      pick: (p) => {
        const T = DM.placeTpl ? DM.placeTpl(A.t, { ...shape, x: p.x, y: p.y, ang: p.ang, ...(t.pxFrom ? { o: 1 } : {}) }, t.k === 'spell') : null;
        if (T) done(T.id);
        nextQueued(); // Multiattack's attacks after Frightful Presence
      }, cancel: () => {
        BAR.redraw();
        nextQueued();
      } });
    return;
  }
  net.RPS.spell = { nm: shape.nm, sh: shape.sh, ft: shape.ft, w: shape.w, dmg: shape.dmg, fx: shape.fx, self: shape.self, ...(shape.free ? { free: 1 } : {}), ...(t.pxFrom ? { at: t.pxFrom } : {}) }; // (from the dragon, not from you)
  const mine = new Set(board.V.tpls.filter((T) => T.own === net.RPS.tok).map((T) => T.id));
  ui.rpMode('spell');
  // on a phone the spell panel folds to a small bar while aiming, so the map is free to tap (a tap
  // on the bar opens it again)
  document.body.classList.add('dnAreaAim');
  const P0 = document.getElementById('rpSpellP');
  if (P0 && !P0.dnFold) {
    P0.dnFold = 1;
    P0.addEventListener('click', (e) => {
      if (document.body.classList.contains('dnAreaAim') && e.target.closest('h3')) P0.classList.toggle('open');
    });
  }
  const id = sid();
  B.pendingArea = { t, tab, mine, at: Date.now(), sid: id, A };
  const rng = t.info ? t.info.rng : t.rng || 0;
  const watch = setInterval(() => {
    const P = B.pendingArea;
    if (!P || P.sid !== id) return clearInterval(watch);
    guide(A.t, shape, rng);
    const T = board.V.tpls.find((q) => q.own === net.RPS.tok && !P.mine.has(q.id));
    if (T) {
      clearInterval(watch);
      guide(null);
      B.pendingArea = null;
      document.body.classList.remove('dnAreaAim');
      done(T.id);
      return;
    }
    // cancelled (back to moving, and no new area has come from the DM since), or given up after a while
    P.off = net.RPS.mode === 'spell' ? 0 : P.off || Date.now();
    if ((P.off && Date.now() - P.off > 4000) || Date.now() - P.at > 120000) {
      clearInterval(watch);
      guide(null);
      B.pendingArea = null;
      document.body.classList.remove('dnAreaAim');
    }
  }, 120);
}
// a player placing an area: the range ring round their token and a warning when the area is out of range
let gsvg = null;
function guide(from, shape, rng) {
  if (!gsvg) {
    gsvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    gsvg.id = 'dnAreaSvg';
    document.body.append(gsvg);
  }
  if (!from || !rng || shape.self || shape.sh === 'emanation' || shape.sh === 'cone' || (shape.sh === 'line' && !shape.free)) {
    gsvg.innerHTML = '';
    return;
  }
  const { view } = camera;
  const b = view.getBoundingClientRect();
  const fx = b.left + camera.panX + from.x * camera.zoom;
  const fy = b.top + camera.panY + from.y * camera.zoom;
  const R = (Math.min(rng, 600) / 5) * CELL * camera.zoom + ((from.sz || 1) * CELL * camera.zoom) / 2;
  const aim = net.RPS && net.RPS.aim;
  const far = aim && !aim.put ? Math.max(Math.abs(aim.x - from.x), Math.abs(aim.y - from.y)) / CELL * 5 - ((from.sz || 1) * 5) / 2 > rng : false;
  let html = `<circle cx="${fx}" cy="${fy}" r="${R}" fill="#5aa9ff0d" stroke="${far ? '#ff6a50' : '#5aa9ff'}" stroke-width="1.5" stroke-dasharray="6 5"/>`;
  if (aim && far) {
    const ax = b.left + camera.panX + aim.x * camera.zoom;
    const ay = b.top + camera.panY + aim.y * camera.zoom;
    html += `<text x="${ax + 14}" y="${ay - 14}" fill="#ff6a50" stroke="#000" stroke-width="3" paint-order="stroke" font-family="IBM Plex Sans,system-ui,sans-serif" font-size="13" font-weight="600">Out of range (${rng} ft)</text>`;
  }
  if (gsvg.innerHTML !== html) gsvg.innerHTML = html;
}
// the area is down: spend, tell the DM table (the save for everyone inside), then damage or healing to roll
async function afterArea(A, t, tab, slot, areas, spot = null, tgts = null) {
  // creatures of the caster's choice in it (Slow, Destructive Wave): the foes are ticked, a click changes that
  const most = (!t.again && t.info && t.info.area && t.info.area.pick) || 0;
  if (most && !tgts) {
    const T = board.V.tpls.find((q) => q.id === areas[0]);
    const cells = new Set(T ? board.tplCells(T).map(([x, y]) => x + ',' + y) : []);
    const far = (x) => (x.x - T.x) ** 2 + (x.y - T.y) ** 2;
    const inside = creatures().filter((x) => x.lv === A.t.lv && !(x.cond || []).includes('dead') && (x.id !== A.t.id || T.sh !== 'emanation') && squaresOf(x, CELL).some((k) => cells.has(k))).sort((x, y) => far(x) - far(y));
    const ticked = inside.filter(isFoe(A));
    const go = (L) => afterArea(A, t, tab, slot, areas, spot, L);
    if (PL.lab || !inside.length) return go(ticked);
    return startChoose({ from: A.t, n: t.n, inside, ticked, max: most, colour: KINDS.spell.c, pick: go });
  }
  if (!spot && (await countered(A, t, tab, slot))) {
    board.V.tpls = board.V.tpls.filter((T) => !areas.includes(T.id));
    return void game.tokChanged();
  }
  if (DM.areasUp) DM.areasUp(areas);
  // it takes its caster away (Thunder Step): where to?
  const to = t.info && t.info.tele && t.info.tele.on === 'always' && !t.again ? t.info.tele : null;
  if (to && !spot && !PL.lab) return startAim({ from: A.t, aslot: { n: `${t.n}: where to?`, aim: 'point', rng: to.ft, k: 'spell' }, colour: KINDS.spell.c, title: '', isFoe: () => false, label: () => '',
    pick: (p) => afterArea(A, t, tab, slot, areas, p.t ? { x: p.t.x, y: p.t.y } : { x: p.x, y: p.y }, tgts), cancel: () => afterArea(A, t, tab, slot, areas, {}, tgts) });
  const [tplId, ...tpls] = areas;
  const I = t.info || {};
  const id = sid();
  spend(BAR.actor() || A, t, tab, slot);
  if (t.onUse) t.onUse();
  if (I.feat) selfEffects(A, t);
  if (t.info) cast(A, t, null, { tpl: tplId, tpls, sid: id, slot, ...(spot || {}), ...(tgts ? { tgts } : {}) });
  else if (B.role === 'dm' && DM.areaAction) DM.areaAction(A.t, t, tplId, id); // a monster's breath, Frightful Presence…
  else log(A, t, null, true);
  const lvl = casterLevel(A, t);
  // (damage that comes later, as creatures enter or start their turns, or by a die for each, isn't rolled now)
  if (I.later || I.rand || (I.again && I.again.only && !t.again)) return;
  if (I.dmg) {
    const d = scaledDamage(I, slot, lvl);
    saveNext(A, t, d, id, `${esc(t.n)} is cast${I.save ? ` · ${I.save.toUpperCase()} save for everyone inside` : ''}`);
  } else if (I.heal) {
    // Mass Cure Wounds: one roll heals up to six creatures in the area (the DM table picks the caster's side inside)
    const h = scaledHeal(I, slot, A.c);
    showNext(A, `${esc(t.n)} is cast`, [['Roll healing', true, async () => {
      const r = await roll(A, { dice: h.dice, bonus: h.bonus ? [{ v: h.bonus, k: 'Spell mod' }] : [], label: `${t.n}: healing`, sid: id });
      if (r) {
        if (B.role === 'player') B.toDm({ t: 'act', k: 'heal', id: A.t.id, n: r.total, tpl: tplId, sid: r.id, sp: t.n });
        else if (DM.healArea) DM.healArea(A.t, tplId, r.total, I.multi ? I.multi.n : 6, r.id, t.n);
      }
    }], ['Done', false, () => {}]]);
  }
}

// ---- a cantrip that is an attack with a weapon you hold (Booming Blade, Green-Flame Blade)
export function withWeapon(A, t, tab) {
  const L = (A.aslots.a || []).filter((w) => w.k === 'atk' && w.hit !== undefined && w.hit !== null && !w.ranged && !w.spellAtk && !w.unarmed && !w.unarmedStrike && !w.flurry && w.aim);
  const go = (w) => use(A, { ...w, id: t.id, n: `${t.n} (${w.n})`, rng: w.lng ? 5 : w.rng, lng: 0, tog: (w.tog || []).filter((g) => !g.thrown), atk: 0, chainAtk: 0, cost: null, spw: t }, tab);
  if (!L.length) return ui.toast(`${t.n} needs a melee weapon in hand.`, true);
  if (L.length === 1 || PL.lab) return go(L[0]);
  showNext(A, `${esc(t.n)}: with which weapon?`, [...L.slice(0, 6).map((w, i) => [esc(w.n), i === 0, () => go(w)]), ['Cancel', false, () => {}]]);
}
/** What jumps from the creature hit to another one near it: the caster picks which (nobody near: nothing). */
export function leap(A, t, first, d) {
  if (!d.dice.length && !(d.bonus > 0)) return;
  if (PL.lab || !creatures().some((o) => o !== first && o !== A.t && o.lv === first.lv && !(o.cond || []).includes('dead') && gapFt(first, o, CELL) <= d.ft)) return;
  startAim({ from: first, aslot: { n: `${t.n}: another creature`, aim: 'foe', rng: d.ft, k: 'spell' }, colour: KINDS.spell.c, title: '', isFoe: (x) => x !== first && (A.kind === 'pc' ? x.k !== 'p' : x.k === 'p'), label: () => '',
    pick: async (p) => {
      const r = await roll(A, { dice: d.dice, bonus: d.bonus ? [{ v: d.bonus, k: 'Spell mod' }] : [], label: `${t.n} → ${nm(p.t)}: damage (${d.type})`.slice(0, 80), to: p.t.id, pend: 1, how: 's', ...(d.type ? { types: [d.type] } : {}), src: 's' });
      if (r) B.pend.set(r.id, { A, t, tgt: p.t, r, kind: 'dmg' });
    }, cancel: () => {} });
}

// ---- aiming at a square inside a cloud or darkness: the DM says whether something is there
/** `then(id)` with the creature the DM says is there, or '' for nobody. Nothing is spent until the DM answers. */
export function askSpot(t, spot, then) {
  const id = sid();
  answerTo(id, (m) => then((m.ok && m.to) || ''));
  B.toDm({ t: 'act', k: 'spot', sid: id, txt: String(t.n).slice(0, 80), x: spot.x, y: spot.y });
  ui.toast('The DM is asked what is there.');
}
/** Nobody was there: the attack or the spell is used up all the same. */
export function missedAir(A, t, tab, slot) {
  if (t.ammo && A.kind === 'pc') ammo(A, t);
  spend(A, t, tab, slot);
  if (t.onUse) t.onUse();
  B.toDm({ t: 'act', k: 'use', txt: `${t.n} at an empty square`.slice(0, 80), tab: B.tab });
  ui.toast(`${t.n}: nothing was there.`, true);
  BAR.redraw();
}

// ---- several targets (item 19 step 3)
export async function castMany(A, t, tab, picks, slot) {
  if (await countered(A, t, tab, slot)) return;
  const I = t.info || {};
  const lvl = casterLevel(A, t);
  // spell attacks (Scorching Ray, Eldritch Blast's beams): one attack per pick, each waiting for the DM
  if (t.spellAtk) {
    const [first, ...rest] = picks;
    B.queue = rest.map((p) => () => act(A, t, tab, p, { free: 1, slot, label: `${t.n} spell attack vs ${nm(p.t)}` }));
    act(A, t, tab, first, { slot });
    return;
  }
  spend(A, t, tab, slot);
  // Magic Missile: the darts are rolled now, one damage roll per creature they went to
  if (I.dmg && !I.save) {
    const d = scaledDamage(I, slot, lvl);
    const by = new Map();
    for (const p of picks) by.set(p.t.id, { t: p.t, n: (by.get(p.t.id) || { n: 0 }).n + 1 });
    await darts(A, t, [...by.values()], d);
    cast(A, t, null, { tgts: [...by.values()].map((g) => g.t), slot });
    return;
  }
  const tgts = [...new Map(picks.map((p) => [p.t.id, p.t])).values()];
  // Mass Healing Word, Prayer of Healing: one roll, each healed
  if (I.heal) {
    const h = scaledHeal(I, slot, A.c);
    const r = await roll(A, { dice: h.dice, bonus: h.bonus ? [{ v: h.bonus, k: 'Spell mod' }] : [], label: `${t.n}: healing` });
    const each = h.pool ? Math.floor((r ? r.total : h.bonus) / tgts.length) : r ? r.total : h.bonus; // Mass Heal: the pool is shared
    for (const x of tgts) heal(A, x, !h.pool && fxFullHeal(x) ? h.dice.reduce((n, d) => n + d, h.bonus) : each, { rid: r && r.id, spell: t.n, slot });
  }
  aid(A, t, tgts, slot);
  const id = sid();
  cast(A, t, null, { tgts, slot, sid: id });
  if (I.save && I.dmg) {
    const d = scaledDamage(I, slot, lvl);
    saveNext(A, t, d, id, `${esc(t.n)}: ${I.save.toUpperCase()} saves called`);
  }
}

// ---- contested checks (item 18): grapple, shove, escape
/** The attacker's side: its check goes to the DM table, which asks the target for theirs and settles it. */
export async function contest(A, t, tab, tgt) {
  const kind = t.contest;
  let other = tgt;
  if (kind === 'escape') {
    const held = (A.t.cond || []).includes('restrained'); // a web holds with no grappler
    other = A.t.gb ? game.tokById(A.t.gb) : held ? A.t : null;
    if (!held && !(A.t.cond || []).includes('grappled')) ui.toast('You aren’t grappled (the DM can still settle it).', true);
  }
  if (!other) {
    ui.toast(kind === 'escape' ? 'Nobody is grappling you on the map: tell the DM.' : 'Pick a creature first.', true);
    return;
  }
  const warn = kind !== 'escape' ? sizeWarning(A.kind === 'mon' && A.m ? sizeName(A.m.z) : 'medium', sizeOfTok(other)) : '';
  if (warn) ui.toast(warn, true);
  spend(A, t, tab);
  const id = sid();
  const sk = A.kind === 'pc' ? (A.c && A.c.sk) || {} : { athletics: t.bon || 0, acrobatics: t.acr || 0 };
  const pick = kind === 'escape' ? betterEscape(sk.athletics || 0, sk.acrobatics || 0) : { k: 'athletics', v: sk.athletics || 0 };
  const msg = { t: 'act', k: 'contest', c: kind, to: other.id, sid: id, a: pick.k === 'athletics' ? 'str' : 'dex' };
  if (B.role === 'player') B.toDm(msg);
  else if (DM.contest) DM.contest(A.t, msg);
  const label = `${t.n}${kind === 'escape' ? '' : ' vs ' + nm(other)}: ${SKILL[pick.k]}`;
  await roll(A, withMods(A, { dice: [20], bonus: pick.v ? [{ v: pick.v, k: SKILL[pick.k] }] : [], label, sid: id }, 'check', pick.k === 'athletics' ? 'str' : 'dex'));
  log(A, t, other, false);
}
const sizeName = (z) => ({ T: 'tiny', S: 'small', M: 'medium', L: 'large', H: 'huge', G: 'gargantuan' })[z] || 'medium';
function sizeOfTok(t) {
  const m = t.mon && library.srd && library.srd.m[t.mon];
  if (m) return sizeName(m.z);
  return (t.sz || 1) >= 4 ? 'gargantuan' : (t.sz || 1) >= 3 ? 'huge' : (t.sz || 1) >= 2 ? 'large' : 'medium';
}

// ---- Lay on Hands (item 22): how many points from the pool; 5 cure a disease or poison
// Preserve Life the same way, from this use's own budget (shared out over several clicks this turn, each
// creature up to half its HP maximum; the Channel Divinity is spent once)
export function layOnHands(A, t, tab, tgt) {
  const who = tgt || A.t;
  const pres = t.preserve ? (B.pres && B.pres.k === B.turnKey + A.t.id ? B.pres : (B.pres = { k: B.turnKey + A.t.id, left: t.preserve, paid: false })) : null;
  const r = !pres && A.c && resourcesOf(A.c).find((x) => x.id === 'loh');
  // (a player's screen doesn't know a friend's hit points: the DM's table stops at half of them)
  const blind = who.hp === undefined;
  const left = pres ? (blind ? pres.left : Math.min(pres.left, Math.max(0, Math.floor((who.hpMax || 0) / 2) - (who.hp || 0)))) : r ? Math.max(0, r.max - (A.st.sh.rs.loh || 0)) : 0;
  const el = showNext(A, `${esc(t.n)} on ${esc(nm(who))}: <span class="keep"><input type="number" min="1" max="${left}" value="${Math.min(left, Math.max(1, (who.hpMax || 0) - (who.hp || 0)) || 5)}" aria-label="Points from the pool"></span> of ${left} left${pres && blind ? ' (up to half their maximum)' : ''}`,
    [['Heal', true, (box) => go(+box.querySelector('input').value, false)], ...(pres ? [] : [['Cure (5)', false, () => go(5, true)]]), ['Cancel', false, () => {}]]);
  const go = (n, cure) => {
    n = Math.max(0, Math.min(left, Math.round(n || 0)));
    if (!n) return;
    if (pres) {
      if (!pres.paid) spend(A, t, tab);
      pres.paid = true;
      pres.left -= n;
      heal(A, who, n, { spell: t.n, half: 1 });
      log(A, t, who, true);
      if (pres.left > 0) ui.toast(`${t.n}: ${pres.left} HP left to share this turn (click it again for another creature).`, true);
      return;
    }
    spend(A, { ...t, cost: null }, tab);
    BAR.patch(A, (sh) => { sh.rs.loh = (sh.rs.loh || 0) + n; });
    if (cure) {
      cond(A, who, 'poisoned', 0);
      log(A, { ...t, n: `${t.n} (cured a disease or poison)` }, who, true);
    } else {
      heal(A, who, n, { spell: t.n });
      log(A, t, who, true);
    }
  };
  if (el) el.querySelector('input').focus();
}
// ---- Use an item: a healing potion (item 22), or anything else (told to the DM)
/** @type {[string, number, number][]} name, d4s, bonus */
const POTIONS = [['Healing', 2, 2], ['Greater', 4, 4], ['Superior', 8, 8], ['Supreme', 10, 20]];
export function potion(A, t, tab) {
  const how = B.house.potion; // the DM's rule for drinking one
  showNext(A, 'Use an item:', [...POTIONS.map(([n, k, b]) => [`Potion: ${n} (${k}d4+${b})`, n === 'Healing', async () => {
    spend(A, { ...t, free: how === 'f' ? 1 : 0 }, how === 'b' ? 'b' : 'a');
    const r = await roll(A, { dice: Array(k).fill(4), bonus: [{ v: b, k: 'Potion' }], label: `Potion of ${n === 'Healing' ? '' : n + ' '}Healing` });
    if (r) heal(A, A.t, r.total, { rid: r.id, spell: 'potion' });
    log(A, { ...t, n: `drank a potion of ${n === 'Healing' ? '' : n.toLowerCase() + ' '}healing` }, null, true);
  }]), ['Something else', false, () => {
    spend(A, t, tab);
    log(A, { ...t, ann: 'used an item — tell the DM what it is' }, null, true);
  }]]);
}
// ---- Metamagic — a sorcerer's options for this spell, each spending sorcery points; false when none fits
const POINTS = [0, 2, 3, 5, 6, 7]; // Flexible Casting: a slot of this level costs
export function metamagic(A, t, tab, slot) {
  const sp = resourcesOf(A.c).find((r) => r.id === 'sp');
  const left = sp ? sp.max - (A.st.sh.rs.sp || 0) : 0;
  const one = t.aim && t.aim !== 'area' && !t.area && !(t.info && t.info.multi);
  const I = t.info || {};
  const saves = !!(t.save || I.save);
  const fit = { careful: saves, heightened: saves, empowered: !!I.dmg, quickened: tab === 'a', twinned: one, distant: true, extended: /minute|hour/i.test(I.dur || ''), subtle: true };
  const opts = CLS.read.metas(A.c).map((m) => ({ ...m, cost: m.sp || Math.max(1, t.lv || 0) })).filter((m) => fit[m.k] && m.cost <= left);
  if (!opts.length) return false;
  showNext(A, `${esc(t.n)}: Metamagic?`, [['None', true, () => use(A, { ...t, meta: 'none' }, tab, slot)], ...opts.map((m) => [`${m.n.replace(/ Spell$/, '')} (${m.cost} SP)`, false, () => {
    // its points are part of the spell's cost, so a cast that is called off costs nothing
    const t2 = { ...t, meta: m.k, metaSay: `${m.n}: ${t.n}`, n: t.n, cost: { ...(t.cost || {}), sp: ((t.cost && t.cost.sp) || 0) + m.cost } };
    if (m.k === 'distant') t2.rng = (t.rng || 5) <= 5 ? 30 : t.rng * 2;
    if (m.k === 'twinned') t2.info = { ...I, multi: { n: 2 } };
    use(A, t2, m.k === 'quickened' ? 'b' : tab, slot);
  }])]);
  return true;
}
/** Empowered Spell, once the damage is rolled: the lowest dice again, up to the Charisma modifier; the new ones count. */
export function empower(A, t, r) {
  const most = Math.max(1, mod((A.c && A.c.ab && A.c.ab.cha) || 10));
  const low = r.dice.map((d, i) => ({ d, v: r.res[i] })).filter((x) => x.v < (x.d + 1) / 2).sort((a, b) => a.v / a.d - b.v / b.d).slice(0, most);
  if (!low.length || PL.lab) return;
  showNext(A, `${esc(t.n)}: <b>${r.total}</b> damage. Empowered Spell?`, [[`Reroll ${low.map((x) => `${x.v} (d${x.d})`).join(', ')}`, true, () => roll(A, { dice: low.map((x) => x.d), bonus: [{ v: -low.reduce((n, x) => n + x.v, 0), k: 'the old dice' }], label: `${t.n}: Empowered Spell`.slice(0, 80), of: r.id })], ['Keep them', false, () => {}]], 'wait');
}
// ---- spent spell slots back (Arcane Recovery, Natural Recovery: levels adding up to the budget, none 6th or
// higher; Eldritch Master: every Pact Magic slot)
export function recover(A, t, tab) {
  if (t.recover.pact) {
    spend(A, t, tab);
    BAR.patch(A, (sh) => { sh.ps = 0; });
    return log(A, t, null, true);
  }
  const one = !!t.recover.one; // one slot of up to that level (a Pearl of Power)
  let left = t.recover.up;
  let paid = false;
  const used = Object.fromEntries(slotsLeft(A.c, A.st.sh).filter((x) => !x.pact).map((x) => [x.lvl, x.used]));
  const step = () => {
    const can = Object.keys(used).map(Number).filter((L) => used[L] > 0 && L <= Math.min(5, left));
    if (!can.length) return paid ? log(A, t, null, true) : ui.toast(`${t.n}: no spent slot of ${Math.min(5, left)}th level or lower.`, true);
    showNext(A, one ? `${esc(t.n)}: which slot?` : `${esc(t.n)}: ${left} level${left > 1 ? 's' : ''} to get back`, [...can.map((L) => [`${ORD[L]} (${used[L]} spent)`, false, () => {
      if (!paid) spend(A, t, tab);
      if (!paid && t.onUse) t.onUse();
      paid = true;
      used[L] -= 1;
      left -= L;
      BAR.patch(A, (sh) => { sh.sl[L] = Math.max(0, (sh.sl[L] || 0) - 1); });
      if (one) return void log(A, t, null, true);
      setTimeout(step, 50);
    }]), [one ? 'Cancel' : 'Done', true, () => paid && log(A, t, null, true)]]);
  };
  step();
}
/** Flexible Casting — a slot into sorcery points (its level), or points into a slot (it gives a spent one back). */
export function flexible(A, t, tab) {
  const sp = resourcesOf(A.c).find((r) => r.id === 'sp');
  const spent = A.st.sh.rs.sp || 0;
  const left = sp ? sp.max - spent : 0;
  const S = slotsLeft(A.c, A.st.sh).filter((x) => !x.pact);
  const go = (f, what) => () => {
    spend(A, { ...t, cost: null }, tab);
    BAR.patch(A, f);
    log(A, { ...t, ann: `${t.n}: ${what}` }, null, true);
  };
  showNext(A, `${esc(t.n)}:`, [
    ...S.filter((x) => x.used < x.n && spent > 0).map((x) => [`${ORD[x.lvl]} slot → ${x.lvl} pt`, false, go((sh) => { sh.sl[x.lvl] = (sh.sl[x.lvl] || 0) + 1; sh.rs.sp = Math.max(0, (sh.rs.sp || 0) - x.lvl); }, `a ${ORD[x.lvl]}-level slot into points`)]),
    ...S.filter((x) => x.lvl <= 5 && x.used > 0 && POINTS[x.lvl] <= left).map((x) => [`${POINTS[x.lvl]} pt → ${ORD[x.lvl]} slot`, false, go((sh) => { sh.rs.sp = (sh.rs.sp || 0) + POINTS[x.lvl]; sh.sl[x.lvl] = Math.max(0, (sh.sl[x.lvl] || 0) - 1); }, `points into a ${ORD[x.lvl]}-level slot`)]),
    ['Cancel', true, () => {}],
  ]);
}
export { hideNext, nextQueued };
export { arm, damageAgain, overPaid, party } from './bar-feats.js';
