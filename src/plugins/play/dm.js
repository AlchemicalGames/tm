// @ts-check
// The DM table's side of remote play: the one authority. It keeps the game clock, rolls every die (the result
// is decided here first, then every screen animates onto it), runs group rolls and writes the game log.
import { game, board, net, library } from '../table-api.js';
import { DM_WHO, PL, active, pushState, stage, toPlayers, whoOf, setDicePic } from './state.js';
import { forPlayers as inTheirWords, seenByPlayers } from './names.js';
import { applyLight } from './light.js';
import * as talk from './dm-talk.js';
import { PERIOD_START, TURN, creatureActed, passTime, settle, spanText, untilHour } from '../../rules/clock.js';
import { cleanRequest, rollDice, forceTotal, worthRolling } from '../../rules/dice.js';
import { isDicePattern, isPlayerColour } from '../../rules/players.js';
import { takeNextAdv } from './next-adv.js';
import { LOG_SEND, addEntry, forPlayers, makeEntry } from '../../rules/game-log.js';
import { canRoll, groupResult, leaveOut, lockGroup, markRolling, newGroup } from '../../rules/group-roll.js';
import { CELL, STAMPS } from '../../stamps/art/index.js';
import { mapScene, trapKind } from '../../engine/scene/index.js';

// what the log and the clock have seen of the table so far
const seen = { pos: new Map(), cond: new Map(), open: null, sprung: /** @type {Set<number> | null} */ (null), tpls: new Set(), cbOn: false, round: 0, uses: new Map(), lv: null };
let n = 0;
const nextId = (p) => p + Date.now().toString(36) + (n++).toString(36);

/** A map (or game save) opened (its clock and log are read in index.js): start watching the table afresh. */
export function dmReset() {
  seen.pos.clear();
  seen.cond.clear();
  seen.open = seen.sprung = null;
  seen.tpls.clear();
  seen.uses.clear();
  // a fight that was under way when the page closed goes on: nothing starts again
  seen.round = (PL.kept && PL.kept.round) || 0;
  seen.cbOn = !!seen.round;
  seen.lv = null;
}
dmReset();

/** The clock as the screens get it (in the state). */
function publicClock() {
  const { CB } = game;
  const fx = {};
  for (const T of board.V.tpls || []) if (PL.tplSeen && PL.tplSeen[T.id] != null) fx[T.id] = PL.tplSeen[T.id];
  PL.ck = { s: PL.clock.s, c: CB.on && CB.started ? 1 : 0, r: CB.round, fx, ...(PL.fxOff ? { fo: 1 } : {}) }; // fo = the DM turned animations off
  return PL.ck;
}

/** Called each time the table's state goes out (tvPack): keeps the clock and the log in step with the table. */
export function dmPack() {
  if (!PL.clock || !board.V.loaded) return {};
  try {
    track();
  } catch (e) {
    console.error(e);
  }
  return { ck: publicClock(), gr: PL.group };
}

/** Add to the log; players get it unless it is secret. What they may read of it is settled now (`pl`), for whoever joins later. */
export function addLog(e) {
  if (!e.secret) {
    const { who, text, sub, roll } = inTheirWords(e);
    const pl = { who, text, sub, roll };
    const same = ({ who, text, sub, roll }) => JSON.stringify({ who, text, sub, roll });
    if (same(e) !== same(pl)) e = { ...e, pl };
  }
  addEntry(PL.log, e);
  if (PL.lab) PL.lab.step(e); // the Lab lists every step
  if (!e.secret && active()) toPlayers({ t: 'log', add: forPlayers([e]) });
  if (PL.stage) PL.stage.logChanged();
}
const now = () => (PL.clock ? PL.clock.s : 0);
const roundNow = () => (game.CB.on && game.CB.started ? game.CB.round : 0);

function entry(o) {
  return makeEntry({ id: nextId('e'), tm: now(), round: roundNow(), ...o });
}

function track() {
  const { V } = board, { CB, tokById } = game;
  const on = active();
  const clock = PL.clock;
  // combat: each round is 6 s; the round in hand when combat ends counts too
  const fighting = !!(CB.on && CB.started);
  if (fighting && !seen.cbOn) {
    settle(clock);
    seen.round = CB.round;
    if (on) addLog(entry({ who: DM_WHO, text: [['Combat started', 1]], kind: 'other' }));
  } else if (fighting && CB.round > seen.round) {
    passTime(clock, TURN * (CB.round - seen.round));
    seen.round = CB.round;
  } else if (!fighting && seen.cbOn) {
    passTime(clock, TURN);
    if (on) addLog(entry({ who: DM_WHO, text: [['Combat over', 1]], kind: 'other', round: 0 }));
  }
  seen.cbOn = fighting;
  const lv = mapScene.cur;
  const levelChanged = seen.lv !== lv;
  seen.lv = lv;
  // movement: 30 ft = 6 s out of combat; one log line per creature until someone else does something
  for (const t of V.tokens) {
    if (t.id === board.held) continue; // still in the DM's hand
    const was = seen.pos.get(t.id);
    seen.pos.set(t.id, [t.x, t.y, t.lv]);
    const c = (t.cond || []).join(',');
    const wasC = seen.cond.get(t.id);
    seen.cond.set(t.id, c);
    if (!on || levelChanged) continue;
    if (was && was[2] === t.lv && !t.forced && !t.tp && (was[0] !== t.x || was[1] !== t.y)) { // (a push and a teleport say so themselves)
      const { ft } = board.wayOf(t, { x: was[0], y: was[1] });
      if (ft > 0) {
        if (!fighting) creatureActed(clock, t.id, { ft });
        logMove(t, ft);
      }
    }
    if (wasC !== undefined && wasC !== c) logConditions(t, wasC ? wasC.split(',') : [], t.cond || []);
  }
  for (const id of [...seen.pos.keys()]) if (!tokById(id)) seen.pos.delete(id);
  // spell areas
  for (const T of V.tpls || []) {
    if (seen.tpls.has(T.id) || T.wait) continue;
    seen.tpls.add(T.id);
    if (PL.tplSeen[T.id] == null) PL.tplSeen[T.id] = clock.s;
    if (!on) continue;
    const by = tokById(T.tok || T.own); // (own: a placed area's caster; its cast is logged for everyone already, so this stays the DM's)
    const name = T.nm || 'a spell area';
    addLog(entry({ kind: 'spell', who: by ? whoOf(by.id) : DM_WHO, text: [[by ? by.nm : 'DM', 1], [' cast '], [name, 1]], secret: !T.tok || !by || !seenByPlayers(by) }));
  }
  // doors and windows opened
  const open = new Set(V.open);
  if (seen.open && on && !levelChanged)
    for (const i of open)
      if (!seen.open.has(i)) {
        const o = mapScene.objects[i];
        const by = seen.uses.get(i);
        seen.uses.delete(i);
        const what = String((o && STAMPS[o.type] && STAMPS[o.type].name) || 'door').replace(/\s*\(.*\)$/, '').toLowerCase();
        const who = by ? whoOf(by) : DM_WHO;
        addLog(entry({ kind: 'other', who, text: [[who.nm, 1], [` opened the ${what}`]], secret: !by }));
      }
  seen.open = open;
  // traps that went off (its mechanism, not who stood on it)
  const sprung = new Set(V.sprung);
  if (seen.sprung && on && !levelChanged)
    for (const i of sprung) {
      const o = seen.sprung.has(i) ? null : mapScene.objects[i];
      if (o) addLog(entry({ kind: 'other', who: DM_WHO, text: [[trapKind(o).name, 1], [' goes off']], secret: !board.cellVisible(o.x, o.y) }));
    }
  seen.sprung = sprung;
  if (on) applyLight(clock.s);
}

function logMove(t, ft) {
  const last = PL.log[PL.log.length - 1];
  const secret = !seenByPlayers(t);
  if (last && last.kind === 'move' && last.who.id === t.id && last.round === roundNow() && last.secret === secret) {
    const total = (last.ft || 0) + ft;
    const e = { ...last, ft: total, text: [[t.nm || 'Someone', 1], [` moved ${total} ft`]], tm: now() };
    addLog(e);
    return;
  }
  addLog({ ...entry({ kind: 'move', who: whoOf(t.id), text: [[t.nm || 'Someone', 1], [` moved ${ft} ft`]], secret }), ft });
}
/** The dnd plug-in has said that this condition came on or off: track() doesn't say it again. */
export function condLogged(id, c, on) {
  const was = seen.cond.get(id);
  if (was === undefined) return;
  const left = was.split(',').filter((x) => x && x !== c);
  seen.cond.set(id, (on ? [...left, c] : left).join(','));
}
function logConditions(t, before, after) {
  const secret = !seenByPlayers(t);
  // the effect's own name (Damage taken, Shield of Faith), not its key
  const nice = (c) => (game.CONDMAP && game.CONDMAP[c] ? game.CONDMAP[c][1] : String(c).replace(/^./, (x) => x.toUpperCase()));
  for (const c of after)
    if (!before.includes(c))
      addLog(entry({ kind: 'condition', who: whoOf(t.id), text: c === 'dead' ? [[t.nm, 1], [' died']] : [[t.nm, 1], [' is now '], [nice(c), 1]], secret }));
  for (const c of before)
    if (!after.includes(c) && c)
      addLog(entry({ kind: 'condition', who: whoOf(t.id), text: [[t.nm, 1], [' is no longer '], [nice(c), 1]], secret }));
}

/**
 * A spoken line in the log. The words are the speaker's own, so they go out as they were said, not through names.js;
 * `players`: who the players read it from when they can't see the speaker. `to`: the players a whisper is for.
 */
function logSaid({ id, text, secret, players }, to) {
  const e = /** @type {any} */ (entry({ kind: 'talk', who: whoOf(id), text, secret }));
  const open = { ...e, secret: false };
  if (players) e.pl = { who: { id: '', nm: players.nm, k: 'n', col: null }, text: players.text, sub: '', roll: null };
  else if (!secret) e.pl = { who: e.who, text: e.text, sub: '', roll: null };
  addEntry(PL.log, e);
  if (PL.lab) PL.lab.step(e);
  if (!secret) net.tvSend({ t: 'log', add: forPlayers([e]) });
  for (const p of to) net.rsTo(p, { t: 'log', add: [players ? { ...open, ...e.pl } : open] });
  if (PL.stage) PL.stage.logChanged();
}
/** The DM has a creature speak, or show an emote (the Social tab). */
export const dmSay = (o) => talk.say(o, logSaid);
export const dmEmote = talk.emote;

/** A remote player's request (hook remoteUp). Returns true if this plug-in owns it. */
export function dmRemoteUp(p, d) {
  if (!p || !p.tok) return false;
  if (d.t === 'roll') {
    playerRoll(p, d);
    return true;
  }
  if (d.t === 'say' || d.t === 'emote') {
    talk.fromPlayer(p, d, logSaid);
    return true;
  }
  // a picture for this player's dice: kept here, sent once to every screen, the token's pattern says 'pic'
  if (d.t === 'dicepic') {
    const t = game.tokById(p.tok);
    if (!t) return true;
    setDicePic(t.id, d.d || null);
    t.pd = d.d ? 'pic' : t.pd === 'pic' ? '' : t.pd;
    game.tokChanged();
    toPlayers({ t: 'dicepic', id: t.id, d: PL.pics.get(t.id) || null });
    pushState();
    return true;
  }
  // their token look and theme colour, kept on the token (and with their character, dnd/dm.js)
  if (d.t === 'look') {
    const t = game.tokById(p.tok);
    if (!t) return true;
    const lk = { ...(t.lk || {}) };
    for (const k of ['th', 'ini', 'cic']) if (typeof d[k] === 'string') d[k] ? (lk[k] = d[k]) : delete lk[k];
    t.lk = Object.keys(lk).length ? lk : undefined;
    // their dice colour (not one another player has) and pattern, from Settings
    if (isPlayerColour(d.dc) && ![...net.RS.pl.values()].some((q) => q !== p && q.on && q.tok && (game.tokById(q.tok) || {}).pc === d.dc)) t.pc = p.pc = d.dc;
    if (isDicePattern(d.dp) || (d.dp === 'pic' && PL.pics.has(t.id))) t.pd = p.pd = d.dp;
    game.tokChanged();
    pushState();
    return true;
  }
  // a player's own action out of combat: one action = 6 s (a door, a chest, stairs, a spell)
  if ((d.t === 'use' || d.t === 'spell') && PL.clock && active()) {
    if (d.t === 'use') seen.uses.set(d.i, p.tok);
    if (!(game.CB.on && game.CB.started)) creatureActed(PL.clock, p.tok, { actions: 1 });
  }
  return false;
}

function playerRoll(p, d) {
  const t = game.tokById(p.tok);
  if (!t || !board.V.loaded) return;
  const req = cleanRequest(d);
  if (!worthRolling(req)) return;
  let g = '';
  const G = PL.group;
  if (d.g && G && G.id === d.g) {
    if (!canRoll(G, t.id)) return; // not in the group, already rolled or locked in
    markRolling(G, t.id);
    g = G.id;
  }
  if (d.insp && t.insp && req.dice.includes(20)) {
    req.adv = 1;
    req.label = (req.label + ' · Inspiration').slice(0, 80);
    t.insp = 0;
    game.tokChanged();
  }
  const rid = typeof d.rid === 'string' && /^[a-z0-9]{4,24}$/.test(d.rid) ? d.rid : nextId('r');
  if (/death sav/i.test(req.label) && !PL.showDs) return deathSaveSecret({ ...rollDice(req), id: rid, who: whoOf(t.id), g: '' }, t);
  publish({ ...rollDice(req), id: rid, who: whoOf(t.id), g }, false);
}
/**
 * a player's death save, with Settings → Rules "Show death saves" off: everyone (the roller too) sees that it
 * was rolled, with ? on the die; only the DM sees the number, and the DM table works out the marks (dnd plug-in).
 */
function deathSaveSecret(roll, t) {
  roll.sh = 0;
  const masked = { ...roll, res: roll.res.map(() => 1), natural: 0, total: 0, mask: 1, sh: 1 };
  if (active()) toPlayers({ t: 'roll', r: masked });
  stage().then((s) => s.play(roll));
  addLog(entry({ kind: 'roll', who: roll.who, text: [[roll.who.nm, 1], [' rolled (secret) '], [roll.label]], roll: { dice: roll.dice, res: roll.res, drop: roll.drop, ...(Array.isArray(roll.ds) ? { ds: roll.ds } : {}), bonus: roll.bonus }, res: roll.total, secret: true }));
  addLog(entry({ kind: 'roll', who: roll.who, text: [[roll.who.nm, 1], [' rolled a death save']] }));
  dispatchEvent(new CustomEvent('tm1:deathsave', { detail: { id: t.id, d20: roll.res[roll.keep >= 0 ? roll.keep : roll.dice.indexOf(20)] || roll.natural, total: roll.total } }));
  pushState();
}
/** other plug-ins add log entries through this (an entry made with the log's own fields). */
export const logEntry = entry;

/**
 * The DM's own roll (the dice bar, a monster card, the DM's Action bar, saves he rolls). private first — it plays
 * on the DM's screen only and its dice stay up with a pop-up: Show players / Modify and show / Hide (reveal.js). Nothing
 * reaches players until he picks. `secret: true` keeps a roll hidden without asking (a rider's damage rolled up front);
 * `batch` shares one pop-up between rolls made together (monster saves).
 */
export function dmRoll(request) {
  if (request && request.next) request = takeNextAdv(request); // the DM playing a creature takes the dice bar's Adv. / Dis.
  const req = cleanRequest(request);
  if (!worthRolling(req)) return null;
  // a monster's roll from its stat card shows as that monster (who), and the caller gets the roll back
  const r0 = rollDice(req);
  const r1 = request.under && r0.total >= request.under ? forceTotal(r0, request.under - 1) : r0; // the Lab's saves fail
  const roll = { ...r1, id: nextId('r'), who: request.who ? whoOf(request.who) : DM_WHO, g: '', ...(request.secret === true ? { own: 1 } : {}) }; // own: whoever asked for it applies it
  if (request.secret === true || !active()) publish(roll, true);
  else publish(roll, true, { batch: typeof request.batch === 'string' ? request.batch : '' });
  return roll;
}

function publish(roll, secret, ask = null) {
  roll.sh = secret ? 0 : 1;
  if (ask) roll.hold = 1; // its dice stay up on the DM's screen until he decides (reveal.js)
  if (!secret && active()) toPlayers({ t: 'roll', r: roll }); // before the state, so the board's die lands with the roll
  const G = PL.group;
  if (roll.g && G && G.id === roll.g) {
    const i = roll.keep >= 0 ? roll.keep : roll.dice.indexOf(20);
    if (groupResult(G, roll.who.id, 20, i >= 0 ? roll.res[i] : roll.natural, roll.total)) G.r[roll.who.id].rid = roll.id;
  }
  stage().then((s) => s.play(roll));
  for (const fn of PL.rollHooks) fn(roll, secret); // e.g. the DM's "apply damage" bar (dnd plug-in)
  const label = roll.label;
  const e = entry({
    kind: /attack/i.test(label) ? 'attack' : 'roll',
    who: roll.who,
    text: [[roll.who.nm, 1], [secret ? ' rolled (secret) ' : ' rolled '], [label]],
    roll: { dice: roll.dice, res: roll.res, drop: roll.drop, ...(Array.isArray(roll.ds) ? { ds: roll.ds } : {}), bonus: roll.bonus },
    res: roll.total,
    secret,
  });
  addLog(e);
  if (ask) import('./reveal.js').then((m) => m.ask(roll, { ...ask, entry: e }));
  pushState();
}

/** The DM asks for a group roll from these creatures. */
export function dmAskGroup(label, ids) {
  if (!ids.length) return;
  PL.group = newGroup(nextId('g'), label, ids.map(whoOf));
  pushState();
  if (PL.stage) PL.stage.boardChanged();
}
export function dmLeaveOut() {
  if (!PL.group || PL.group.locked) return;
  leaveOut(PL.group);
  pushState();
  if (PL.stage) PL.stage.boardChanged();
}
export function dmLockIn() {
  const G = PL.group;
  if (!G || G.locked) return;
  lockGroup(G);
  const rolled = G.who.filter((w) => G.r[w.id]);
  addLog(entry({
    kind: 'roll',
    who: DM_WHO,
    text: [['DM', 1], [' locked in the group roll: '], [G.label, 1]],
    sub: rolled.map((w) => `${w.nm} ${G.r[w.id].tot}`).join(' · ') || 'no rolls',
  }));
  pushState();
  if (PL.stage) PL.stage.boardChanged();
  setTimeout(() => {
    if (PL.group === G) {
      PL.group = null;
      pushState();
      if (PL.stage) PL.stage.boardChanged();
    }
  }, 3000);
}

/** The DM's clock buttons: '+600' pass 10 min, 'set:Dusk', 'rest:3600'. */
export function dmClock(a) {
  if (!PL.clock) return;
  const c = PL.clock;
  if (/^\+\d+$/.test(a)) passTime(c, +a.slice(1));
  else if (a.startsWith('set:') && PERIOD_START[a.slice(4)] != null) passTime(c, untilHour(c.s, PERIOD_START[a.slice(4)]));
  else if (a.startsWith('rest:')) {
    const sec = +a.slice(5);
    passTime(c, sec);
    addLog(entry({ kind: 'other', who: DM_WHO, text: [['The party took a '], [sec >= 28800 ? 'long rest' : 'short rest', 1]], sub: spanText(sec) }));
    for (const fn of PL.restHooks) fn(sec >= 28800 ? 'long' : 'short'); // characters get HP, slots and hit dice back
  } else return;
  pushState();
  library.saveSession();
  applyLight(c.s);
}

/** A player joined or came back: the log so far (hook remoteWelcome). */
export function dmWelcome(send) {
  send({ t: 'log', all: forPlayers(PL.log).slice(-LOG_SEND) });
  for (const [id, d] of PL.pics) send({ t: 'dicepic', id, d }); // the players' dice pictures
  send(talk.talkWelcome());
}

/** The token menu (DM): give or take back inspiration for a party token. */
export function dmTokMenu(t, menu) {
  if (t.k !== 'p' || !active()) return;
  const row = document.createElement('div');
  row.className = 'row plInspRow';
  const b = document.createElement('button');
  b.className = 'sm' + (t.insp ? ' on' : '');
  b.textContent = t.insp ? 'Take back inspiration' : 'Give inspiration';
  b.title = 'Inspiration: the player can spend it for advantage on a d20 roll';
  b.onclick = () => {
    t.insp = t.insp ? 0 : 1;
    game.tokChanged();
    b.textContent = t.insp ? 'Take back inspiration' : 'Give inspiration';
    b.classList.toggle('on', !!t.insp);
    addLog(entry({ kind: 'other', who: whoOf(t.id), text: t.insp ? [[t.nm, 1], [' gained '], ['inspiration', 1]] : [[t.nm, 1], [' lost inspiration']] }));
  };
  row.append(b);
  const last = menu.lastElementChild;
  menu.insertBefore(row, last);
}
