// @ts-check
// the Action bar's short words: slot labels that fit 52 px, and superiority dice as "4 × d8 + 1 × d6".
export const shortName = (n) => String(n).replace('Opportunity attack', 'Opportunity').replace('Object Interaction', 'Interact').replace('Escape a grapple', 'Escape')
  .replace(/^Cunning Action: /, '').replace(/^Nimble Escape: /, '').replace('Readied action', 'Readied').replace('Primeval Awareness', 'Awareness')
  .replace('Commander’s Strike', 'Commander').replace("Commander's Strike", 'Commander').replace('Precision Attack', 'Precision').replace('Second Wind', '2nd Wind')
  .replace('Action Surge', 'Surge').replace(/^Sentinel (strike|attack)$/i, 'Sentinel').replace('Deflect Missiles Attack', 'Deflect atk').replace('Deflect Missiles', 'Deflect');
/** The log's words for something used: "used Dodge", but a text with its own verb stays ("grapples Goblin", "readied Dagger"). */
export const usedWords = (what) => (/^[a-z]/.test(String(what)) ? String(what) : `used ${what}`);
export const diceSummary = (dice) => {
  const n = {};
  for (const d of dice) n[d] = (n[d] || 0) + 1;
  return Object.entries(n).sort((a, b) => +b[0] - +a[0]).map(([d, k]) => `${k} × d${d}`).join(' + ');
};
