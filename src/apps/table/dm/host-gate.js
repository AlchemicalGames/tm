// Players ask to join and the DM lets them in. With "Ask before letting players in" on (the default), a
// new browser that joins waits ("Waiting for the DM to let you in…") and nothing about the game is sent to it until
// the DM presses Let in on its card. Turn away ends its connection; after the third Turn away its browser ID goes on
// the blocklist (settings/blocked-players.json in the library, wherever things are saved), and later requests from it
// are turned away without asking. A browser let in comes back without asking (a dropped connection, a reload) until
// End session or New link. Remove never blocks.
import { prefs } from '../prefs.js';
import { nameOnlyOn, setNameOnly } from './join-options.js';
import { github } from '../files.js';
import { dock } from '../../../plugins/play/index.js';
import { blip } from '../../../plugins/play/sound.js';
import { addTurnAway, blockEntry, isBlocked, unblock } from '../../../net/join-gate.js';

export const BLOCK_PATH = 'settings/blocked-players.json';
const OK_KEY = 'remote-ok'; // { code, ids }: browsers let in for this link
const TURN_KEY = 'remote-turned'; // { pid: times turned away }
const ASK_KEY = 'remote-ask'; // '0': let everyone in (the setting is on by default)
const BLOCK_KEY = 'remote-blocked'; // the blocklist in this browser too (the library's copy needs a place chosen)

export const GATE = { wait: new Map(), blocked: [], loaded: false, code: '' };
const read = (k, d) => {
  try {
    return JSON.parse(prefs.getItem(k) || 'null') || d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    prefs.setItem(k, JSON.stringify(v));
  } catch {
    // kept for this page only
  }
};
export const askOn = () => prefs.getItem(ASK_KEY) !== '0';
export function setAsk(on) {
  try {
    prefs.setItem(ASK_KEY, on ? '1' : '0');
  } catch {
    // this page only
  }
}
function okIds(code) {
  const o = read(OK_KEY, {});
  return new Set(o.code === code && Array.isArray(o.ids) ? o.ids : []);
}
function letInId(code, pid) {
  const ids = okIds(code);
  ids.add(pid);
  write(OK_KEY, { code, ids: [...ids].slice(-200) });
}
/** End session or New link: everyone asks again next time. */
export function forgetLetIn() {
  write(OK_KEY, {});
}
addEventListener('tm1:endsession', forgetLetIn); // dnd's End session (dm-live.js)

/** The blocklist from the library (once a session; [] when there's none). */
export async function loadBlocked() {
  if (GATE.loaded) return GATE.blocked;
  GATE.loaded = true;
  let lib = [];
  try {
    if (github.chosen()) lib = JSON.parse(await github.loadDoc(BLOCK_PATH)).blocked || [];
  } catch {
    lib = [];
  }
  const here = read(BLOCK_KEY, []);
  GATE.blocked = [...(Array.isArray(lib) ? lib : []), ...here.filter((b) => b && !lib.some((x) => x && x.id === b.id))];
  return GATE.blocked;
}
async function saveBlocked() {
  write(BLOCK_KEY, GATE.blocked);
  if (!github.chosen()) return; // no place chosen yet: this browser only (no question in the middle of a game)
  try {
    await github.saveDoc(BLOCK_PATH, JSON.stringify({ blocked: GATE.blocked }, null, 1) + '\n', 'Blocked players');
  } catch (e) {
    console.warn('blocklist', e);
  }
}

const say = (ctx, m) => {
  try {
    ctx.c.send(m);
  } catch {
    // gone
  }
};
const shut = (ctx, why) => {
  say(ctx, { t: 'end', why });
  setTimeout(() => {
    try {
      ctx.c.close();
    } catch {
      // gone
    }
  }, 400);
};

/**
 * Before rsJoin: let the join go on now (true), or hold it (false). `go()` finishes the join when the DM lets them in.
 * `known`: this browser is already a player in this session (a reconnect).
 */
export async function gate(ctx, d, { code, known, name, sub = '', go, onChange }) {
  const pid = String(d.pid);
  const bid = String(d.bid || d.pid); // this browser (the player ID is new on every Join)
  await loadBlocked();
  if (isBlocked(GATE.blocked, bid)) {
    shut(ctx, 'away');
    return false;
  }
  if (known || !askOn() || okIds(code).has(bid)) return true;
  const was = GATE.wait.get(pid);
  if (was && was.card) was.card.remove();
  const w = { ctx, pid, bid, name, sub, go, card: null };
  GATE.wait.set(pid, w);
  say(ctx, { t: 'wait' });
  w.card = card(w, code, onChange);
  blip(880, 0.12);
  setTimeout(() => blip(1175, 0.14), 140);
  onChange();
  ctx.c.on('close', () => {
    if (GATE.wait.get(pid) !== w) return;
    GATE.wait.delete(pid);
    if (w.card) w.card.remove();
    onChange();
  });
  return false;
}

/** Let a waiting player in. */
export function letIn(pid, code, onChange) {
  const w = GATE.wait.get(pid);
  if (!w) return;
  GATE.wait.delete(pid);
  if (w.card) w.card.remove();
  letInId(code, w.bid);
  w.go();
  onChange();
}
/** Turn a waiting player away; the third time, their browser goes on the blocklist. */
export function turnAway(pid, onChange) {
  const w = GATE.wait.get(pid);
  if (!w) return;
  GATE.wait.delete(pid);
  if (w.card) w.card.remove();
  const counts = read(TURN_KEY, {});
  const { counts: next, block } = addTurnAway(counts, w.bid);
  write(TURN_KEY, next);
  shut(w.ctx, 'away');
  if (block) {
    GATE.blocked = [...GATE.blocked.filter((b) => b.id !== w.bid), blockEntry(w.bid, w.name, w.sub)];
    saveBlocked();
  }
  onChange();
}
/** Take a browser off the blocklist: it can ask again (and has three more Turn aways). */
export function unblockId(pid, onChange) {
  GATE.blocked = unblock(GATE.blocked, pid);
  const counts = read(TURN_KEY, {});
  delete counts[pid];
  write(TURN_KEY, counts);
  saveBlocked();
  onChange();
}

function card(w, code, onChange) {
  const box = document.createElement('div');
  box.className = 'joinAsk';
  box.dataset.pid = w.pid;
  const t = document.createElement('div');
  t.className = 'joinAskT';
  t.textContent = `${w.name}${w.sub ? ` (${w.sub})` : ''} wants to join`;
  const yes = document.createElement('button');
  yes.className = 'primary';
  yes.textContent = 'Let in';
  yes.title = 'Let ' + w.name + ' join the game';
  yes.onclick = () => letIn(w.pid, code, onChange);
  const no = document.createElement('button');
  no.textContent = 'Turn away';
  no.title = 'Say no: after the third time, this browser is blocked';
  no.onclick = () => turnAway(w.pid, onChange);
  box.append(t, yes, no);
  dock(box);
  return box;
}

/** The remote-play panel's part: the setting, who's waiting, Blocked (n) with Unblock. */
export function gateUI(box, code, onChange) {
  if (!box) return;
  let part = box.querySelector('#rsGate');
  if (!part) {
    part = document.createElement('div');
    part.id = 'rsGate';
    box.append(part);
  }
  part.replaceChildren();
  const lab = document.createElement('label');
  lab.className = 'rsAsk';
  const ck = document.createElement('input');
  ck.type = 'checkbox';
  ck.id = 'rsAskChk';
  ck.checked = askOn();
  ck.onchange = () => setAsk(ck.checked);
  lab.append(ck, ' Ask before letting players in');
  lab.title = 'A new player waits until you press Let in; people you let in come back without asking until End session or New link';
  const lab2 = document.createElement('label');
  lab2.className = 'rsAsk';
  const ck2 = document.createElement('input');
  ck2.type = 'checkbox';
  ck2.id = 'rsNameChk';
  ck2.checked = nameOnlyOn();
  ck2.onchange = () => {
    setNameOnly(ck2.checked);
    onChange(true); // the join screens waiting now show or hide "Just a name"
  };
  lab2.append(ck2, ' Let players join with just a name');
  lab2.title = 'Players without a D&D Beyond sheet can join with a name only';
  part.append(lab, lab2);
  for (const w of GATE.wait.values()) {
    const row = document.createElement('div');
    row.className = 'rsP rsWait';
    const nm = document.createElement('span');
    nm.className = 'rsNm';
    nm.textContent = w.name + ' is waiting';
    const yes = document.createElement('button');
    yes.className = 'sm';
    yes.textContent = 'Let in';
    yes.onclick = () => letIn(w.pid, code, onChange);
    const no = document.createElement('button');
    no.className = 'sm';
    no.textContent = 'Turn away';
    no.onclick = () => turnAway(w.pid, onChange);
    row.append(nm, yes, no);
    part.append(row);
  }
  if (!GATE.blocked.length) return;
  const det = document.createElement('details');
  det.className = 'rsBlocked';
  const sum = document.createElement('summary');
  sum.textContent = `Blocked (${GATE.blocked.length})`;
  det.append(sum);
  for (const b of GATE.blocked) {
    const row = document.createElement('div');
    row.className = 'rsP';
    const nm = document.createElement('span');
    nm.className = 'rsNm';
    nm.textContent = `${b.name || 'Player'}${b.ch ? ' (' + b.ch + ')' : ''} · ${b.at ? new Date(b.at).toLocaleDateString() : ''}`;
    const un = document.createElement('button');
    un.className = 'sm';
    un.textContent = 'Unblock';
    un.title = 'They can ask to join again';
    un.onclick = () => unblockId(b.id, onChange);
    row.append(nm, un);
    det.append(row);
  }
  part.append(det);
}
