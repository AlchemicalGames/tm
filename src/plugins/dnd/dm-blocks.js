// @ts-check
// The table acts on the blocks that used to be DM
// notes. Summon (the DM picks the creature; it appears by the caster, on their side, acting after them), proxy (a
// movable effect its owner moves from their bar), transform (Polymorph, Wild Shape: the token becomes the beast and
// changes back at 0 HP), illusion (players see it as real; only the DM's card knows), compel (the DM writes the
// command, privately; a reminder on the creature's turns) and terrain / lasting zones (difficult ground, saves on
// entering, starting or ending a turn inside). Rules help, never enforce: every card has Skip, and the DM can undo
// anything from the token menu. DM table only; loaded at the first spell cast (dm-spells.js blocks()).
import { game, board, net, ui, library } from '../table-api.js';
import { PL, loadLive, dock, whoOf, seenByPlayers, toPlayer } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { loadSlots } from '../../rules/srd/load.js';
import { slug } from '../../rules/slot-apply.js';
import { diceList } from '../../rules/blocks/dice.js';
import { upDice } from '../../rules/targeting.js';
import { squaresOf } from '../../rules/effects.js';
import { heldBy } from './dm-riders.js';
import { spotsBy } from './dm-spots.js';
import { rollDie } from '../../core/random.js';
import { CLS } from '../../rules/blocks/cls.js';
import { MOST, countOf, crNum, fits, limits, wildShape } from '../../rules/summoning.js';
import { dismiss, revert } from './dm-over.js';
import { charOf, log } from './dm.js';
// reaching all dm-play.js reaches keeps the bundler from splitting the DM table's chunks (budgets.test.mjs)
import './dm-play.js';
import { esc } from '../../ui/html.js';

export { endOwn, over } from './dm-over.js';
let api = null; // dm-play.js: startSave, setCond, concTag, damage, placeTpl
export function start(a) {
  api = a;
}
const now = () => (PL.clock ? PL.clock.s : 0);
const hidden = (t) => !seenByPlayers(t);
const say = (t, text, secret = hidden(t)) => log(t, [[t.nm || 'Someone', 1], [text]], secret);
const SZN = { T: 1, S: 1, M: 1, L: 2, H: 3, G: 4 };
const NEW = ['summon', 'proxy', 'transform', 'illusion', 'compel', 'terrain', 'zone'];
const mine = (list) => (list || []).filter((b) => b && NEW.includes(b.b));
const playerOf = (t) => (t && net.RS && net.RS.on ? [...net.RS.pl.values()].find((p) => p.on && p.tok === t.id) : null);
const tell = (t, m) => {
  const p = playerOf(t);
  if (p) toPlayer(p, { t: 'msg', m: String(m).slice(0, 300) });
};

/** A slot by its name (spells first), from the whole set: the SRD, the DM's books, the game's custom abilities. */
export async function slotNamed(name) {
  const set = await loadSlots(true);
  const n = String(name || '').toLowerCase().replace(/’/g, "'");
  let hit = null;
  for (const s of set.values()) if (s.for !== 'monster' && String(s.name).toLowerCase().replace(/’/g, "'") === n && (!hit || s.kind === 'spell')) hit = s;
  return hit;
}
const failList = (s) => {
  const sv = [...(s.always || []), ...(s.hit || [])].find((b) => b && b.b === 'save');
  return mine([...(s.fail || []), ...((sv && sv.fail) || [])]);
};
// Wild Shape with no slot of its own (a sheet's feature): the druid's own beast, CR by level
const WILD = { b: 'transform', into: 'a beast you have seen', type: 'beast', cr: 'druid', self: true, dur: 3600 };

/** What a cast's effects carry: whose concentration (an id) holds them, how long they last, its slot; `l`: its level, when Dispel Magic can end it. */
const heldBySpell = (s, b, d) => ({ cc: d.cc || '', dur: d.dur || b.dur || 0, slot: d.slot || (s && s.level) || 0, l: s && s.kind === 'spell' && !/instant/i.test(s.dur || '') ? d.slot || s.level || 0 : 0 });
/** The concentration that would have held it is already gone (the DM pressed the card too late). */
function late(cc, sp) {
  if (!cc || board.V.tokens.some((o) => o.ccId === cc)) return false;
  ui.toast(`${sp}: its caster is no longer concentrating, so nothing happens.`, true);
  return true;
}

/** A spell or ability was used (castFor, logUse): its always-blocks. `d`: with `cc`, `dur` and `slot` of the cast. */
export async function onCast(me, sp, d, targets, dc) {
  const s = await slotNamed(sp);
  const list = s ? mine(s.always) : /wild shape/i.test(sp) ? [WILD] : [];
  const T = d && d.tpl ? board.V.tpls.find((q) => q.id === d.tpl) : null;
  for (const b of list) DO[b.b]({ b, me, sp: (s && s.name) || sp, T, targets: targets || [], dc, d: d || {}, held: heldBySpell(s, b, d || {}), item: !!s && s.for === 'item' });
}
/** A creature failed the save of a spell with fail-blocks (Polymorph, Command…). */
export async function onFail(me, sp, t, dc, d = {}) {
  const s = await slotNamed(sp);
  for (const b of s ? failList(s) : []) DO[b.b]({ b, me, sp: s.name, T: null, targets: [t], dc, d: {}, held: heldBySpell(s, b, d) });
}

/** A monster's action controls it (Enslave, Possession): the same card and reminders, until `cond` ends. */
export function compelled(me, sp, t, b, cond) {
  DO.compel({ b, me, sp, targets: [t], held: heldBySpell(null, b, {}) });
  if (cond && t.cmp) t.cmp.c = cond;
}

// ---- a card in the dock
function card(html, onClick) {
  const el = document.createElement('div');
  el.className = 'round dnBk';
  el.dataset.await = '0';
  el.innerHTML = html;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (b && onClick(b.dataset.k, el, b) !== false) el.remove();
  });
  dock(el);
  return el;
}
const CSS = '.dnBk{padding:10px 12px}.dnBk h4{margin:0 0 4px}.dnBk .sub{color:#b9b2a3;font-size:12.5px;margin-bottom:6px}.dnBk .row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}.dnBk select,.dnBk input{background:#0f1216;border:1px solid #39404d;border-radius:7px;color:inherit;font:inherit;padding:4px 6px}.dnBk input[type=text]{flex:1;min-width:160px}';
{
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
}

// ---- creatures from the SRD: a summons list or a type and a CR
const lvlOf = (t) => {
  const c = charOf(t);
  if (c) return c.lvl || 1;
  const M = t && t.mon && library.srd && library.srd.m[t.mon];
  return M ? Math.max(1, Math.round(crNum(M.cr))) : 1;
};
/** A druid's Wild Shape: by their druid level and circle, or (a creature with no sheet) by its level. */
function druid(t) {
  const c = charOf(t);
  const W = c && CLS.read ? wildShape(CLS.read.features(c)) : null;
  if (W) return W;
  const L = lvlOf(t);
  return { cr: L >= 8 ? 1 : L >= 4 ? 0.5 : 0.25, dur: Math.max(1, Math.floor(L / 2)) * 3600, still: L >= 8 ? '' : L >= 4 ? 'fly' : 'fly,swim' };
}
/** What a block allows, cast with this slot; `of`: whose level counts. */
function limitsOf(b, by, slot, of = by) {
  if (b.cr === 'druid') {
    const W = druid(by);
    return limits({ ...b, cr: W.cr }, { still: W.still });
  }
  const M = !charOf(of) && of && of.mon && library.srd ? library.srd.m[of.mon] : null;
  return limits(b, { slot, level: M ? 0 : lvlOf(of), cr: M ? crNum(M.cr) : 0 });
}
function choices(b, L) {
  const SRD = library.srd;
  if (!SRD) return [];
  if (b.list) return b.list.split(/\s*,\s*/).map((n) => library.srdByName.get(n.toLowerCase())).filter(Boolean);
  return Object.keys(SRD.m).filter((k) => fits(L, SRD.m[k])).sort((x, y) => SRD.m[x].n.localeCompare(SRD.m[y].n));
}
const options = (keys) => keys.map((k) => `<option value="${esc(k)}">${esc(library.srd.m[k].n)} (CR ${esc(library.srd.m[k].cr)})</option>`).join('');


const DO = {
  summon({ b, me, sp, d, held, item: slotted }) {
    library.srdLoad().then(() => {
      const L = limitsOf(b, me, held.slot);
      const keys = choices(b, L);
      if (!keys.length || (!b.list && !b.type && b.cr === undefined && b.what && slotted)) return say(me, `: ${sp} — the DM places ${b.what || 'the creature'}`, true);
      const many = Math.min(MOST, b.dice ? (diceList(b.dice) || []).reduce((s, x) => s + rollDie(x), 0) : countOf(L, library.srd.m[keys[0]].cr)); // a Horn of Valhalla's spirits
      const el = card(`<h4>${esc(me.nm || 'Someone')}: ${esc(sp)}</h4><div class="sub">Summons ${esc(b.what || 'a creature')}. It appears beside them, on their side, and acts after them.</div>
<div class="row"><select class="w">${options(keys)}</select><label>How many <input class="n" type="number" min="1" max="${MOST}" value="${many}" style="width:52px"></label></div>
<div class="row"><button class="primary" data-k="go" title="Put it on the map">Summon</button><button data-k="x" title="The DM places it himself">Skip</button></div>`, (k, el) => {
        if (k !== 'go' || late(held.cc, sp)) return;
        const key = el.querySelector('.w').value;
        const n = Math.max(1, Math.min(MOST, +el.querySelector('.n').value || 1));
        summon(me, key, n, b, sp, held, Number.isFinite(d.x) && Number.isFinite(d.y) ? { lv: me.lv, x: d.x, y: d.y } : null);
      });
      // the weaker they are, the more of them come
      if (L.each.length) el.querySelector('.w').onchange = (e) => (el.querySelector('.n').value = countOf(L, library.srd.m[e.target.value].cr));
    });
  },
  proxy({ b, me, sp, T, d, held, targets }) {
    if (/^spiritual weapon$/i.test(sp)) return; // its own token (dm-spells.js), as before
    const N = T || api.placeTpl(me, { sh: 'cube', ft: 5, nm: sp, ...spotOf(d, targets, me), ...(board.FX && board.FX[b.what] ? { fx: b.what } : {}) });
    Object.assign(N, { own: me.id, pm: b.move || 0, pe: held.dur ? now() + held.dur : 0, ...(held.cc ? { cc: held.cc } : {}) }); // it goes with its caster's concentration
    if (board.FX && board.FX[b.what] && !N.fx) N.fx = b.what;
    game.tokChanged();
    if (b.move) say(me, `: ${sp} can be moved up to ${b.move} ft (from their bar)`);
  },
  transform({ b, me, sp, held, targets }) {
    const who = b.self ? [me] : targets.filter(Boolean);
    if (!who.length) return;
    library.srdLoad().then(() => {
      for (const t of who) {
        const keys = choices(b, limitsOf(b, me, held.slot, t));
        card(`<h4>${esc(t.nm || 'Someone')}: ${esc(sp)}</h4><div class="sub">Turns into ${esc(b.into || 'another form')}. At 0 HP it changes back.</div>
<div class="row"><select class="w">${options(keys)}</select></div>
<div class="row"><button class="primary" data-k="go" title="Change the token into it">Transform</button><button data-k="x" title="No change">Skip</button></div>`, (k, el) => {
          if (k === 'go' && !late(held.cc, sp)) transform(t, el.querySelector('.w').value, sp, { ...held, dur: b.cr === 'druid' ? druid(me).dur : held.dur });
        });
      }
    });
  },
  illusion({ b, me, sp, T, d }) {
    if (b.look === 'self') {
      say(me, b.n > 1 ? ` is surrounded by ${b.n} illusory copies (an attack may hit a copy instead: the DM rolls)` : ' leaves an illusory double', true);
      return;
    }
    const N = T || api.placeTpl(me, { sh: 'cube', ft: Math.min(b.size || 5, 20), nm: sp, x: Number.isFinite(d.x) ? d.x : me.x + CELL, y: Number.isFinite(d.y) ? d.y : me.y });
    N.ill = b.check || 'investigation'; // never sent to players (net/player-view.js)
    game.tokChanged();
    illusionCard(N, me, b);
  },
  compel({ b, me, sp, held, targets }) {
    for (const t of targets.filter(Boolean)) {
      t.cmp = { by: me.id, sp, what: b.what || '', end: held.dur ? now() + held.dur : 0, ctl: !!b.control, cmd: '', ...(held.cc ? { cc: held.cc } : {}) };
      game.tokChanged();
      card(`<h4>${esc(t.nm || 'Someone')}: ${esc(sp)}</h4><div class="sub">${esc(t.nm || 'It')} ${esc(b.what || 'is compelled')}.${b.control ? ' You run its turns as the caster says.' : ''}</div>
<div class="row"><input class="c" type="text" maxlength="160" placeholder="The command (only you${playerOf(me) ? ' and ' + esc(me.nm) : ''} see it)"></div>
<div class="row"><button class="primary" data-k="go" title="Keep it; a reminder comes on its turns">Keep</button><button data-k="x" title="Close (the reminder stays)">Close</button></div>`, (k, el) => {
        if (k !== 'go') return;
        const cmd = el.querySelector('.c').value.trim().slice(0, 160);
        t.cmp.cmd = cmd;
        if (cmd) {
          log(me, [[me.nm || 'Someone', 1], [` → ${t.nm || 'someone'}: “${cmd}”`]], true);
          if (me.k === 'p') tell(me, `${sp} on ${t.nm || 'them'}: “${cmd}”`);
          if (t.k === 'p') tell(t, `${sp}: you must ${cmd}`);
        }
      });
    }
  },
  terrain({ b, me, sp, T }) {
    if (T && b.difficult) T.dif = difOf(b);
    say(me, `: ${sp} — ${b.what || 'the ground changes'}${b.difficult ? ` (difficult terrain: each foot costs ${difOf(b)})` : ''}`);
    game.tokChanged();
  },
  zone({ b, me, sp, T, dc, d }) {
    if (!T) return;
    Object.assign(T, { zn: sp, own: T.own || me.id, dc: T.dc || dc || 13, sl: T.sl || d.slot || 0 });
    if (b.near) T.znN = b.near; // being this near counts too (Flaming Sphere, Prismatic Wall)
    if (b.difficult) T.dif = difOf(b); // the zone's own ground and sight
    if (b.obscures === 'heavy') T.obs = 1; // creatures inside are hidden from the players (screen/spell-areas.js fxHides)
    game.tokChanged();
  },
};

/** Where a movable effect appears: the spot picked, beside the creature picked, else beside the caster. */
const spotOf = (d, targets, me) => (Number.isFinite(d.x) && Number.isFinite(d.y) ? { x: d.x, y: d.y } : { x: (targets[0] || me).x + CELL, y: (targets[0] || me).y });
/** How many feet each foot of a difficult area costs: 2, or what the block says (Plant Growth: 4). */
const difOf = (b) => (b.cost > 2 ? Math.min(8, b.cost) : 2);

// ---- summons
function summon(me, key, n, b, sp, held, spot = null) {
  const M = library.srd.m[key];
  const sz = SZN[M.z] || 1;
  const side = me.k === 'm' ? 'm' : 'n';
  const end = held.dur ? now() + held.dur : 0;
  const CB = game.CB;
  const at = CB && CB.started ? CB.ord.find((o) => o.id === me.id) : null;
  (spot ? [[spot.x, spot.y], ...spotsBy(spot, n - 1)] : spotsBy(me, n)).forEach(([x, y], i) => {
    const t = { id: game.tokId(), k: side, nm: M.n, mon: key, sz, col: null, cond: [], hide: !!me.hide, lv: me.lv, x, y, hp: M.hp, hpMax: M.hp, own: me.id, sum: sp, sumEnd: end, ...(held.cc ? { sumCc: held.cc } : {}), ...(held.l ? { suml: held.l } : {}), ...(b.stays === 'hostile' ? { sumHo: 1 } : {}) };
    board.V.tokens.push(t);
    if (at && game.cbInsert) game.cbInsert({ id: t.id, init: at.init, tb: at.tb - 0.001 * (i + 1) }); // straight after the caster
  });
  if (at && game.cbChanged) game.cbChanged();
  say(me, ` summons ${n > 1 ? n + ' × ' : ''}${M.n} (${sp})`);
  game.tokChanged();
}

// ---- transform: the token takes the creature's statistics; its own come back at 0 HP or when it ends (dm-over.js)
function transform(t, key, sp, { cc, dur, l }) {
  const M = library.srd.m[key];
  if (!M) return;
  if (!t.tf) t.tf = { mon: t.mon || null, hp: t.hp, hpMax: t.hpMax, sz: t.sz, ax: t.sh && t.sh.ax ? t.sh.ax.slice() : null, ...(t.aid ? { aid: t.aid } : {}), ...(t.spd ? { spd: t.spd } : {}) };
  Object.assign(t.tf, { sp, end: dur ? now() + dur : 0, into: key, cc: cc || '', l: l || 0, past: 0 });
  t.mon = key;
  t.sz = SZN[M.z] || 1;
  game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hpMax: M.hp, hp: M.hp, aid: undefined } });
  // a character keeps their sheet; the beast's attacks join their bar (the DM's next sheet carries their rows)
  if (t.k === 'p') {
    t.spd = parseInt(M.sp, 10) || 0;
    t.shp = { n: M.n, ac: parseInt(M.ac, 10) || 10, spd: t.spd, ...(cc ? {} : { off: 1 }) }; // what its player's screen shows; off: they can change back
  }
  if (t.k === 'p' && t.sh) {
    const pre = slug(M.n) + '/';
    loadSlots(true).then((set) => {
      const ids = [...set.keys()].filter((id) => id.startsWith(pre) && set.get(id).roll && set.get(id).roll.attack).slice(0, 6);
      t.sh = { ...t.sh, ax: [...new Set([...(t.tf.ax || []), ...ids])].slice(0, 30) };
      game.tokChanged();
    });
  }
  say(t, ` turns into ${/^[aeiou]/i.test(M.n) ? 'an' : 'a'} ${M.n} (${sp})`);
  game.tokChanged();
}

// ---- illusions: the DM's card says which areas are illusions; a player who sees through one is told privately
function illusionCard(T, me, b) {
  const players = net.RS && net.RS.on ? [...net.RS.pl.values()].filter((p) => p.on && p.tok && p.tok !== me.id) : [];
  card(`<h4>Illusion: ${esc(T.nm)}</h4><div class="sub">Everyone sees it as real. A ${esc(b.check || 'investigation')} check (an action) can see through it: tell that player.</div>
<div class="row">${players.map((p) => `<button data-k="p:${esc(p.tok)}" title="Tell them privately it’s an illusion">Tell ${esc((game.tokById(p.tok) || {}).nm || p.name || 'player')}</button>`).join('')}<button data-k="end" title="Take it off the map">End it</button><button data-k="x" title="Close this card">Close</button></div>`, (k, el, btn) => {
    if (k === 'end') {
      board.V.tpls = board.V.tpls.filter((q) => q !== T);
      if (board.removeScar) board.removeScar(T.id);
      game.tokChanged();
      return;
    }
    if (k.startsWith('p:')) {
      const t = game.tokById(k.slice(2));
      if (t) {
        tell(t, `${T.nm} is an illusion: you see through it.`);
        say(t, ` sees through ${T.nm}`, true);
      }
      btn.disabled = true;
      return false;
    }
  });
}

// ---- turns, moves and time
const cellsOf = (T) => new Set(board.tplCells(T).map(([x, y]) => x + ',' + y));
/** The squares of an area and those within `ft` of it. */
const wider = (cells, ft) => {
  const n = Math.round(ft / 5);
  const out = new Set();
  for (const k of cells) {
    const [x, y] = k.split(',').map(Number);
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) out.add(x + dx + ',' + (y + dy));
  }
  return out;
};
/** Where a zone does its work: its squares, and those near it when it says so. */
const zoneCells = (T) => (T.znN ? wider(cellsOf(T), T.znN) : cellsOf(T));
const inside = (t, cells) => squaresOf(t, CELL).some((k) => cells.has(k));
const stamp = () => (game.CB && game.CB.round) + ':' + (game.CB && game.CB.ord && game.CB.ord[game.CB.pos] ? game.CB.ord[game.CB.pos].id : '');
/** Run a zone's list (enter / start / end) on a creature. */
async function zoneRun(T, t, when) {
  const s = await slotNamed(T.zn);
  const z = s && mine(s.always).find((b) => b.b === 'zone');
  const list = z && z[when];
  if (!list || !list.length) return;
  const by = game.tokById(T.own);
  if (z.foes && by && (by.k === 'p') === (t.k === 'p')) return; // only creatures hostile to its caster
  // (Prismatic Wall's light does nothing more to a creature it has blinded)
  if (list.every((b) => b.b === 'save' && (b.fail || []).length && b.fail.every((x) => x.b === 'condition' && (t.cond || []).includes(x.cond)))) return;
  t.zst = t.zst || {};
  const k = T.id + when;
  if (t.zst[k] === stamp()) return; // once a turn
  t.zst[k] = stamp();
  const why = `${(by && by.nm) || 'Someone'}: ${T.zn}`.slice(0, 70);
  const cc = T.cc || ''; // what it puts on somebody ends with the area's concentration
  const put = (x, c, ...how) => api.setCond(x, c, 1, by || undefined, ...how) && api.concTag(x, c, cc);
  const up = upDice({ up: s.scale && s.scale.slot, lvl: s.level || 0 }, T.sl); // cast higher, every turn's damage is too
  for (const b of list) {
    if (b.b === 'save') {
      const dm = (b.fail || []).find((x) => x.b === 'damage');
      const cd = (b.fail || []).find((x) => x.b === 'condition' && x.cond !== 'stopped');
      const cur = game.CB && game.CB.started && game.CB.ord[game.CB.pos];
      const beside = (b.fail || []).filter((x) => x.b === 'buff' || (x.b === 'condition' && x !== cd));
      const onFail = !beside.length && !(cd && cd.escape) ? null : (x) => {
        for (const y of beside) {
          if (y.b === 'buff') put(x, y.look, y.dur || 0);
          else if (y.cond === 'stopped') put(x, 'stopped', 6, { who: cur ? cur.id : x.id, at: 'end' }); // for the rest of this turn
          else put(x, y.cond, y.dur || 0);
        }
        if (cd && cd.escape) setTimeout(() => heldBy(x, by || x, cd.escape, cd.cond), 0); // once the condition is on
      };
      const sprung = () => { // a trap has done its work, whoever saved
        board.V.tpls = board.V.tpls.filter((q) => q !== T);
        game.tokChanged();
      };
      api.startSave({ targets: [t.id], a: b.a, dc: b.dc || T.dc || 13, why, half: !!b.half, from: by ? by.id : '', cond: cd ? cd.cond : '', dur: cd && cd.cond !== 'prone' ? cd.dur || 0 : 0, spell: s.for !== 'item', cc, onFail: z.once ? (x) => (onFail && onFail(x), sprung()) : onFail, onSave: z.once ? sprung : null, // until removed unless it says
        ...(dm ? { spellDmg: true, spec: { dice: (diceList(dm.dice) || []).concat(up), bonus: dm.bonus || 0, type: dm.type || '' } } : {}) });
      const note = (b.fail || []).find((x) => x.b === 'note');
      if (note) say(t, ` must save against ${T.zn} (on a fail: ${note.say})`, true);
    } else if (b.b === 'damage') {
      const live = await loadLive();
      const r = live.dm.dmRoll({ dice: (diceList(b.dice) || []).concat(up), bonus: b.bonus ? [b.bonus] : [], label: `${T.zn}: ${t.nm || 'someone'}`.slice(0, 80), who: by ? by.id : undefined, secret: true });
      if (r && r.total > 0) api.damage(t, r.total, { who: whoOf(by ? by.id : 'dm'), label: T.zn });
    }
  }
}
/** A creature's turn starts (prev: whose turn just ended). */
export function onTurn(t, prev) {
  for (const T of board.V.tpls || []) {
    if (!T.zn) continue;
    const cells = zoneCells(T);
    if (prev && prev.lv === T.lv && inside(prev, cells)) zoneRun(T, prev, 'end');
    if (t && t.lv === T.lv && inside(t, cells)) zoneRun(T, t, 'start');
  }
  if (t && t.cmp) {
    const C = t.cmp;
    const by = game.tokById(C.by);
    const text = `${t.nm || 'It'} ${C.what}${C.cmd ? ': “' + C.cmd + '”' : ''} (${C.sp}${by ? ', ' + by.nm : ''})`;
    ui.toast(text);
    if (t.k === 'p') tell(t, `${C.sp}: you ${C.cmd ? 'must ' + C.cmd : C.what.replace(/^is /, 'are ').replace(/^(obeys|follows|attacks|must)/, (m) => ({ obeys: 'obey', follows: 'follow', attacks: 'attack', must: 'must' })[m])}`);
  }
}
/** A token moved (was: where from): difficult ground it crossed, zones it entered. */
export function onMoved(t, was) {
  if (!t || !was) return;
  for (const T of board.V.tpls || []) {
    if (T.lv !== t.lv || (!T.dif && !T.zn)) continue;
    const near = zoneCells(T);
    if (T.zn && inside(t, near) && !inside({ ...t, x: was.x, y: was.y }, near)) zoneRun(T, t, 'enter');
    if (!T.dif || t.tp) continue; // (a teleport crosses nothing)
    const n = crossed(was, t, cellsOf(T));
    if (!n) continue;
    const ft = n * 5 * ((T.dif > 1 ? T.dif : 2) - 1); // Plant Growth and Wall of Thorns cost 4 ft per foot
    if (t.sh) {
      t.sh = { ...t.sh, ft: (t.sh.ft || 0) + ft };
      game.tokChanged();
    }
    say(t, ` crossed ${n * 5} ft of difficult ground (${T.nm}): +${ft} ft of movement`, true);
  }
}
function crossed(a, b, cells) {
  const x0 = Math.floor(a.x / CELL);
  const y0 = Math.floor(a.y / CELL);
  const x1 = Math.floor(b.x / CELL);
  const y1 = Math.floor(b.y / CELL);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  let k = 0;
  for (let i = 1; i <= n; i++) if (cells.has(Math.round(x0 + ((x1 - x0) * i) / n) + ',' + Math.round(y0 + ((y1 - y0) * i) / n))) k++;
  return k;
}
/** A player moved their proxy (act 'pxmv'), or the DM did from the bar. */
export function pxmv(me, d) {
  const T = board.V.tpls.find((q) => q.id === d.id);
  if (!T || T.own !== me.id || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return;
  const ft = Math.round((Math.max(Math.abs(d.x - T.x), Math.abs(d.y - T.y)) / CELL) * 5);
  T.x = d.x;
  T.y = d.y;
  say(me, ` moves ${T.nm} ${ft} ft${T.pm && ft > T.pm + 2 ? ` (it can move ${T.pm})` : ''}`);
  game.tokChanged();
}
/** Once a second: summons, movable effects, forms and compulsions that ran out; forms at 0 HP change back. */
export function tick() {
  const t0 = now();
  let ch = false;
  dismiss(board.V.tokens.filter((o) => o.sumEnd && o.sumEnd <= t0), 'its time is up');
  const out = board.V.tpls.filter((T) => T.pe && T.pe <= t0);
  if (out.length) {
    board.V.tpls = board.V.tpls.filter((T) => !out.includes(T));
    for (const T of out) if (board.removeScar) board.removeScar(T.id);
    ch = true;
  }
  for (const t of board.V.tokens) {
    if (t.tf && (t.hp || 0) <= 0) revert(t, '0 hit points');
    else if (t.tf && t.tf.end && t.tf.end <= t0) revert(t, 'its time is up');
    if (t.cmp && t.cmp.end && t.cmp.end <= t0) {
      delete t.cmp;
      ch = true;
    }
  }
  if (ch) game.tokChanged();
}
/** Is anything here still this module's to watch (a saved game opened with forms, summons or zones)? */
export const busy = () => board.V.tokens.some((o) => o.tf || o.cmp || o.sumEnd) || board.V.tpls.some((T) => T.zn || T.dif || T.pe);
