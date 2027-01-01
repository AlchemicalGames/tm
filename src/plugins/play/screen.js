// @ts-check
// A remote player's side of remote play: the clock, the group board and the log come from the DM table; a roll
// goes to the DM, who decides the result; the dice start tumbling here at once and land on it when it comes back.
import { PL, bubbles, stage, toDm, release, fx, setDicePic } from './state.js';
import { applyLight } from './light.js';
import { LOG_MAX, addEntry } from '../../rules/game-log.js';
import { cleanRequest, worthRolling } from '../../rules/dice.js';
import { takeNextAdv } from './next-adv.js';

/** The table's state arrived (hook tvApply). */
export function playerApply(S) {
  PL.ck = S.ck && Number.isFinite(S.ck.s) ? S.ck : null;
  const G = S.gr && typeof S.gr === 'object' && Array.isArray(S.gr.who) ? S.gr : null;
  const changed = JSON.stringify(G) !== JSON.stringify(PL.group);
  PL.group = G;
  if (changed && (G || PL.stage)) stage().then((s) => s.boardChanged());
  applyLight(PL.ck ? PL.ck.s : null);
}

const okEntry = (e) => e && typeof e === 'object' && typeof e.id === 'string' && e.who && Array.isArray(e.text);
/** A message for this plug-in (hook tvMessage). */
export function playerMessage(m) {
  if (m.t === 'roll') {
    const r = m.r;
    if (!r || !Array.isArray(r.dice) || !Array.isArray(r.res) || r.dice.length !== r.res.length) return true;
    const wait = PL.pend.get(r.id);
    if (wait) {
      PL.pend.delete(r.id);
      wait(r);
    } else stage().then((s) => s.play(r));
    return true;
  }
  // a DM's roll shown (or changed and shown) after he rolled it in private; a verdict on a roll that waited
  if (m.t === 'reveal') {
    const r = m.r;
    if (r && Array.isArray(r.dice) && Array.isArray(r.res) && r.dice.length === r.res.length) stage().then((s) => s.play(r));
    return true;
  }
  if (m.t === 'verdict') {
    release(m.rid, m.v);
    dispatchEvent(new CustomEvent('tm1:verdict', { detail: m }));
    if (m.from || m.to) fx().then((f) => f.verdict(m));
    return true;
  }
  // damage or healing that landed, an action without a roll, an animation, a dice picture
  if (m.t === 'hit' || m.t === 'ann' || m.t === 'fx') {
    fx().then((f) => f.message(m));
    return true;
  }
  if (m.t === 'say' || m.t === 'emote') {
    bubbles().then((b) => (m.t === 'say' ? b.showSay(m) : b.showEmote(m, !!m.still)));
    return true;
  }
  if (m.t === 'talkset') {
    PL.talkOff = !m.on;
    return true;
  }
  if (m.t === 'dicepic') {
    setDicePic(m.id, m.d);
    return true;
  }
  if (m.t === 'log') {
    if (Array.isArray(m.all)) PL.log = m.all.filter(okEntry).slice(-LOG_MAX);
    if (Array.isArray(m.add)) for (const e of m.add) if (okEntry(e)) addEntry(PL.log, e);
    if (PL.stage) PL.stage.logChanged();
    return true;
  }
  return false;
}

let n = 0;
/** This player rolls: the request goes to the DM; the dice start tumbling now. `g`: a group roll's id. */
export function playerRoll(request, g = '') {
  // the dice bar's Adv. / Dis. count for the next roll made anywhere (the Action bar, the Sheet, the dice), any dice
  const req = cleanRequest(takeNextAdv(request));
  if (!worthRolling(req)) return Promise.resolve(null);
  const rid = 'p' + Math.random().toString(36).slice(2, 8) + (n++).toString(36);
  const insp = PL.useInsp && req.dice.includes(20) ? 1 : 0;
  if (insp) PL.useInsp = false;
  const result = new Promise((resolve) => {
    PL.pend.set(rid, resolve);
    setTimeout(() => {
      if (PL.pend.get(rid) === resolve) {
        PL.pend.delete(rid);
        resolve(null); // no answer from the DM table: the dice stop and fade
      }
    }, 8000);
  });
  toDm({ t: 'roll', rid, dice: req.dice, label: req.label, ...(req.bonus.length ? { bonus: req.bonus } : {}), ...(req.adv ? { adv: req.adv } : {}), ...(req.aa ? { aa: 1 } : {}), ...(g ? { g } : {}), ...(insp ? { insp: 1 } : {}), ...(req.to ? { to: req.to } : {}), ...(req.sid ? { sid: req.sid } : {}),
    ...(req.pend ? { pend: 1 } : {}), ...(req.fx ? { fx: req.fx } : {}), ...(req.of ? { of: req.of } : {}), ...(req.neg ? { neg: req.neg } : {}), ...(req.rr ? { rr: req.rr } : {}), ...(req.rd ? { rd: req.rd } : {}), ...(req.mn ? { mn: req.mn } : {}), ...(req.tri ? { tri: 1 } : {}), ...(req.md ? { md: req.md } : {}), ...(req.mx ? { mx: 1 } : {}), ...(req.cr ? { cr: req.cr } : {}), ...(req.src ? { src: req.src } : {}), ...(req.types ? { types: req.types } : {}), ...(req.dt ? { dt: req.dt } : {}), ...(req.how ? { how: req.how } : {}) });
  stage().then((s) => s.playMine(rid, { ...req, adv: insp ? 1 : req.adv }, result, g));
  return result; // the roll as the DM decided it (or null), e.g. for a death saving throw
}
