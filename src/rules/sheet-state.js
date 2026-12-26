// What changes on a character's sheet in play (kept on the party token as `sh`): slots and uses spent, death saves, this
// turn's actions, coins, items. Kept apart from the character itself (character.js, which passes these on), so the DM
// table's game rules load without the sheet reader.

export const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
// eslint-disable-next-line no-control-regex -- control characters are what it removes
export const clip = (v, max) => String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

/** How many items a character can be given at the table, and how long their names can be (the Armoury's longest has 57 letters). */
export const MAX_GIFTS = 200;
export const ITEM_CHARS = 80;

/** The five coins, smallest first. */
export const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];
/** Coins from anywhere (a sheet, a file, an older sheet without them): { cp, sp, ep, gp, pp }, whole numbers ≥ 0. */
export function cleanCoins(o) {
  const out = {};
  for (const k of COINS) out[k] = o && typeof o === 'object' ? clampInt(o[k], 0, 9999999, 0) : 0;
  return out;
}

/** The per-game sheet state, cleaned: { a, b, r: action/bonus/reaction used, ft: feet moved this turn, sl: { level: spent },
 *  ps: pact slots spent, ds: [successes, failures], hd: hit dice spent, rs: { counter: used } (ki, rage…),
 *  x: attacks made in this turn's Attack action (Extra Attack), dsh: Dashes this turn }. */
export function sheetState(s) {
  const o = s && typeof s === 'object' ? s : {};
  const sl = {};
  for (let L = 1; L <= 9; L++) {
    const n = clampInt(o.sl && o.sl[L], 0, 9, 0);
    if (n) sl[L] = n;
  }
  const ds = Array.isArray(o.ds) ? [clampInt(o.ds[0], 0, 3, 0), clampInt(o.ds[1], 0, 3, 0)] : [0, 0];
  const rs = {};
  // counters (features read from the sheet have ids like "f3k9"), up to 24, and the charges spent of up to 24 items
  // (by their Armoury id: "arm.wand-of-magic-missiles")
  if (o.rs && typeof o.rs === 'object') for (const re of [/^[a-z0-9]{1,8}$/, /^(arm|my)\.[a-z0-9-]{1,64}$/]) for (const k of Object.keys(o.rs).filter((x) => re.test(x)).slice(0, 24)) {
    const n = clampInt(o.rs[k], 0, 100, 0);
    if (n) rs[k] = n;
  }
  const out = { a: o.a ? 1 : 0, b: o.b ? 1 : 0, r: o.r ? 1 : 0, ft: clampInt(o.ft, 0, 9999, 0), sl, ps: clampInt(o.ps, 0, 9, 0), ds, hd: clampInt(o.hd, 0, 20, 0), rs, x: clampInt(o.x, 0, 8, 0), dsh: clampInt(o.dsh, 0, 4, 0) };
  // a multiclass character's hit dice spent, by size ({ 10: 2, 6: 1 }); Song of Rest's die had since the last rest
  if (o.hk && typeof o.hk === 'object') {
    const hk = {};
    for (const d of [6, 8, 10, 12]) if (clampInt(o.hk[d], 0, 20, 0)) hk[d] = clampInt(o.hk[d], 0, 20, 0);
    if (Object.keys(hk).length) out.hk = hk;
  }
  if (o.sg) out.sg = 1;
  if (typeof o.rd === 'string' && o.rd) out.rd = clip(o.rd, 80); // the action it has readied (its slot's id), until its next turn
  // which of the character's items are equipped (indexes into its gear, then the added ones); unset =
  // the set that matches the sheet's AC (rules/gear.js). gx: items the player added by hand.
  if (Array.isArray(o.eq)) out.eq = [...new Set(o.eq.filter((i) => Number.isInteger(i) && i >= 0 && i < 300))].slice(0, 300);
  if (Array.isArray(o.gx)) out.gx = o.gx.map((g) => clip(g, ITEM_CHARS)).filter(Boolean).slice(0, MAX_GIFTS);
  // slots added from the + catalogue (slot ids: spell.shield, book.alert, custom.x and so on)
  if (Array.isArray(o.ax)) out.ax = [...new Set(o.ax.filter((i) => typeof i === 'string' && i.length > 0 && i.length <= 80))].slice(0, 30);
  // the ones of those a weapon item put there (removing the weapon takes its attack off again)
  if (Array.isArray(o.axw)) out.axw = [...new Set(o.axw.filter((i) => typeof i === 'string' && i.length > 0 && i.length <= 80))].slice(0, 30);
  // items used up (item slot ids, "ammo.arrow"…): how many of each
  if (o.iu && typeof o.iu === 'object') {
    const iu = {};
    for (const k of Object.keys(o.iu).slice(0, 16)) if (/^[a-z0-9.-]{1,64}$/.test(k) && clampInt(o.iu[k], 0, 999, 0)) iu[k] = clampInt(o.iu[k], 0, 999, 0);
    if (Object.keys(iu).length) out.iu = iu;
  }
  // item counts set by hand on the Items tab (item key → how many; 0 = gone)
  if (o.qn && typeof o.qn === 'object') {
    const qn = {};
    for (const k of Object.keys(o.qn).slice(0, 300)) if (k.length <= ITEM_CHARS + 2) qn[k] = clampInt(o.qn[k], 0, 9999, 0);
    if (Object.keys(qn).length) out.qn = qn;
  }
  // days (long rests) until something is back (rules/charges.js); weapons thrown this fight and not picked up (rules/thrown.js)
  for (const [key, most] of [['dy', 400], ['th', 99]]) {
    if (!o[key] || typeof o[key] !== 'object') continue;
    const m = {};
    for (const k of Object.keys(o[key]).slice(0, 40)) if (k.length <= ITEM_CHARS + 2 && clampInt(o[key][k], 0, most, 0)) m[k] = clampInt(o[key][k], 0, most, 0);
    if (Object.keys(m).length) out[key] = m;
  }
  // ammunition spent since the last Recover ammo (item key → how many)
  if (o.as && typeof o.as === 'object') {
    const as = {};
    for (const k of Object.keys(o.as).slice(0, 12)) if (k.length <= ITEM_CHARS + 2 && clampInt(o.as[k], 0, 999, 0)) as[k] = clampInt(o.as[k], 0, 999, 0);
    if (Object.keys(as).length) out.as = as;
  }
  // the coins now (a full replacement for the sheet's, once anything changes them at the table)
  if (o.coins && typeof o.coins === 'object') out.coins = cleanCoins(o.coins);
  return out;
}

/** A new turn: the action, bonus action, reaction and movement come back. */
export function newTurn(s) {
  const out = { ...sheetState(s), a: 0, b: 0, r: 0, ft: 0, x: 0, dsh: 0 };
  delete out.rd; // what was readied is over
  return out;
}
