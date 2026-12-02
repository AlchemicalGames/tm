// A remote player's side of remote play (TM0.8): the clock, the group board and the log come from the DM table; a roll
// goes to the DM, who decides the result; the dice start tumbling here at once and land on it when it comes back.
import { PL, stage, toDm } from './state.js';
import { applyLight } from './light.js';
import { LOG_MAX, addEntry } from '../../rules/game-log.js';
import { cleanRequest } from '../../rules/dice.js';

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
  const req = cleanRequest(request);
  if (!req.dice.length) return Promise.resolve(null);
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
  toDm({ t: 'roll', rid, dice: req.dice, label: req.label, ...(req.bonus.length ? { bonus: req.bonus } : {}), ...(req.adv ? { adv: req.adv } : {}), ...(g ? { g } : {}), ...(insp ? { insp: 1 } : {}), ...(req.to ? { to: req.to } : {}), ...(req.sid ? { sid: req.sid } : {}) });
  stage().then((s) => s.playMine(rid, { ...req, adv: insp ? 1 : req.adv }, result, g));
  return result; // TM0.9: the roll as the DM decided it (or null), e.g. for a death saving throw
}
