// The scene contract: what the DM table may tell each screen (docs/scene-contract.md). Allow-lists: a field that isn't
// here never leaves the table, and the console says so once, so something new has to be put in one of the groups first.
//
//   everyone   the in-person TV and every player
//   own        only the player whose token it is
//   dm         never sent
//
// Pure, and loaded on the DM table only: the screens need just PROTOCOL (schema.js) to know the version.

const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

/** The table's state (one level, as a screen gets it). */
export const STATE = {
  everyone: words(`id lvl found open sprung seeds entered seen manual fog dark sticky grid look anim diag
    tokens tpls scars gore cb wind wx wl ck gr fxw`),
  tv: words('shown'), // the hidden things found and the traps sprung so far: [[number, object]]
  dm: words(''),
};

/** A creature on the map. */
export const TOKEN = {
  everyone: words(`id k nm sz col cond hide lv x y pic pc pd lk
    bl ic mk rch dn dk dkc
    cc ccId ccSp cdu cte exh rsv gb mkBy sw pal wear dmgT dmgL`),
  // bl bloodied, ic/mk the icon and picture it shows, rch a monster's reach when it is longer than 5 ft, dn knocked down, dk/dkc how it died; pal: whose companion it is (their bar acts from it); then what its effects' pop-up says
  own: words('sh spd insp bi ew gd agn shp'), // shp: the other shape they have, for their own bar and sheet
  // hit points, the stat block, its sheet, what the DM table keeps for running it, and a disguised form's real numbers
  dm: words(`hp hpMax exHp mxd mxk swb tie thp mon ch npc pid foe tf aid cmp own sum sumEnd sumCc suml sumHo swl swEnd zst aur forced rrN tdm ff og gres
    red shield uncanny deflect ax gx tht tz ivb imu spl ccL rtl aw wk nh tp sanDc`), // mxd, mxk: maximum hit points drained, and those a long rest leaves; swb: who swallowed it; tie: conditions that end with another; nh: the condition its bar on healing ends with; ccL: the slot its concentration spell was cast with; rtl: levels above its own of what hits back; aw: Arcane Ward's hit points; wk: what any damage ends; tp: it just teleported; sanDc: the save DC of the Sanctuary on it; ax, gx: actions and items the DM added to a monster or NPC; imu: what it can't be affected by again yet; spl: how often it split
};

/** A spell area. */
export const AREA = {
  everyone: words('id lv sh x y ang ft w dmg nm by own fx tok o pm pw obs'),
  dm: words('dc sl zn znN znR dif pe ill cc mk mkA wait'), // wait: somebody may still counter the spell, so no player sees it yet; its save's DC, the slot it was cast with, that it is an illusion, whose concentration holds it
};

/** Who a message may go to. A type that isn't here goes to nobody. */
export const AUDIENCE = {
  everyone: words('nomap map snap patch live ping spark trap prul wind wx wxf fx hb'),
  tv: words('view center dmhello wl say emote'), // say and emote: the DM table sends each player their own (dm-talk.js)
  players: words('goto pic roll log reveal verdict hit ann dicepic'),
  one: words('welcome roster wait twin end msg sheet oa save saveEnd prompt contest coins gift cat talkset'), // never broadcast
};

const told = new Set();
/** Something the contract doesn't know was kept back: say so once (a test that sees the message fails). */
function unknown(what) {
  if (told.has(what)) return;
  told.add(what);
  console.error(`Scene contract: ${what} isn't in src/net/scene-contract.js, so no screen gets it`);
}

/** `from` with only the fields in `allowed`; one that is in no group is reported. */
export function keep(from, allowed, groups, what) {
  const out = {};
  for (const key of Object.keys(from)) {
    if (allowed.has(key)) out[key] = from[key];
    else if (!Object.values(groups).some((group) => group.has(key))) unknown(`${what} field "${key}"`);
  }
  return out;
}

/** May this message go to every player (or to the TV)? Never one meant for a single player, or a secret roll. */
export function mayBroadcast(m, to) {
  if (!AUDIENCE.everyone.has(m.t) && !AUDIENCE[to].has(m.t)) return false;
  return !isSecret(m);
}
/** A roll or a log entry the DM hasn't shown: no player gets it, not even on its own. */
export const isSecret = (m) =>
  ((m.t === 'roll' || m.t === 'reveal') && !!m.r && m.r.sh === 0) ||
  (m.t === 'log' && [...(m.all || []), ...(m.add || [])].some((entry) => entry && entry.secret));

/**
 * What is wrong with a state that is about to go to (or has reached) a screen: [] when it keeps the contract.
 * @param {'tv' | 'player'} audience
 * @param {any} s
 * @param {{ tok?: string }} [who] the player's own token
 * @returns {string[]}
 */
export function sceneProblems(audience, s, { tok = '' } = {}) {
  const bad = [];
  const check = (o, allowed, what) => {
    for (const key of Object.keys(o)) if (!allowed.some((group) => group.has(key))) bad.push(`${what}: ${key}`);
  };
  check(s, audience === 'tv' ? [STATE.everyone, STATE.tv] : [STATE.everyone], 'state');
  for (const t of s.tokens || []) {
    const mine = audience === 'player' && t.id === tok;
    const marks = t.sh && Object.keys(t.sh).every((key) => key === 'ds'); // death save marks, for everyone
    check(t, [TOKEN.everyone, ...(mine ? [TOKEN.own] : []), ...(marks ? [new Set(['sh'])] : [])], `token ${t.id}`);
    if (t.rsv && 'dc' in t.rsv) bad.push(`token ${t.id}: rsv.dc`);
  }
  for (const T of s.tpls || []) check(T, [AREA.everyone], `area ${T.id}`);
  if (audience === 'player' && (s.found || []).length) bad.push('state: found');
  return bad;
}
