// @ts-check
// the dice bar's Adv. / Dis. (tray.js) is read here, by every roll a person makes on either screen: a player's
// (screen.js), the DM's dice bar (live.js) and the DM playing a creature from the Action bar (bar-flow.js). It counts
// for the next roll only, with any dice: a roll with a d20 doubles that d20; one without rolls the whole set twice
// (`aa`, rules/dice.js). Death saves never take it.

/** The roll request with the lit Adv. / Dis. on it (and the button turned off), or the request as it was. */
export function takeNextAdv(req) {
  const nx = +document.body.dataset.nextAdv || 0;
  if (!nx || !req || req.adv || !Array.isArray(req.dice) || !req.dice.length || /death/i.test(req.label || '')) return req;
  delete document.body.dataset.nextAdv;
  dispatchEvent(new Event('tm1:nextd20'));
  return { ...req, adv: nx, ...(req.dice.includes(20) ? {} : { aa: 1 }) };
}
