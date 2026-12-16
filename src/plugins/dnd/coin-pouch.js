// TM1.17.0 (K3): the Coin Pouch, the first slot on the Items tab. It shows a character's coins and what they come to in
// gold, changes one coin into another (1 pp = 10 gp = 20 ep = 100 sp = 1000 cp, whole coins only), gives coins to
// another player (who gets a pop-up and a log line) and, behind the pencil, lets them be set by hand. Coins live in the
// sheet state (`sh.coins`, first read from the PDF). A player's gift goes to the DM table as `coins` (UP), which moves
// the coins and tells the other player (`coins` DOWN). The DM can give from anyone and set anyone's purse.
// Loaded on the first click of the pouch.
import { TABLE } from '../table-api.js';
import { PL, whoOf, dock } from '../play/index.js';
import { coinsOf, coinTotalGp, exchange, giveCoins } from '../../rules/gear.js';
import '../../rules/actions.js'; // (keeps gear.js in the same chunk as the rules the bar loads: one file for players, not two)
import { sheetState } from '../../rules/character.js';
import { B, BAR, DM } from './bar-state.js';
import { ICONS } from './icons.js';
import { esc } from '../../ui/html.js';

const ORDER = ['pp', 'gp', 'ep', 'sp', 'cp'];
const NAME = { pp: 'platinum', gp: 'gold', ep: 'electrum', sp: 'silver', cp: 'copper' };
const TINT = { pp: '#dfe6ee', gp: '#f0c75e', ep: '#c9d39a', sp: '#c6c9cf', cp: '#c8835a' };
const CSS = `#dnPouch{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(var(--ui,1));z-index:30;width:372px;box-sizing:border-box;
  background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.55);color:var(--text);font:13px/1.4 var(--font-body),system-ui,sans-serif;padding:0 0 10px}
#dnPouch[hidden]{display:none}
#dnPouch .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);font:600 15px 'Cinzel',Georgia,serif;color:var(--gold2);cursor:move}
#dnPouch .hd svg{width:18px;height:18px}#dnPouch .hd .sp{flex:1}
#dnPouch .hd button{all:unset;cursor:pointer;color:var(--muted);padding:0 4px;font:400 18px system-ui}#dnPouch .hd button:hover{color:var(--gold2)}
#dnPouch .hd .ed{font-size:14px}#dnPouch .hd .ed.on{color:var(--gold2)}
#dnPouch .cs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:10px 12px 4px}
#dnPouch .c{display:flex;flex-direction:column;align-items:center;gap:2px;background:#20242c;border:1px solid #333a47;border-radius:9px;padding:6px 0}
#dnPouch .c i{width:14px;height:14px;border-radius:50%;box-shadow:inset 0 -2px 0 #0004}
#dnPouch .c b{font:600 15px var(--font-body),system-ui;color:var(--text)}#dnPouch .c small{font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
#dnPouch .c input{width:46px;box-sizing:border-box;background:#14171c;border:1px solid var(--line);border-radius:5px;color:var(--text);font:600 13px system-ui;text-align:center;padding:2px}
#dnPouch .tot{padding:2px 12px 8px;color:var(--muted);font-size:12px}#dnPouch .tot b{color:var(--gold2)}
#dnPouch .row{display:flex;align-items:center;gap:6px;padding:6px 12px;border-top:1px solid #2a2f3a;flex-wrap:wrap}
#dnPouch .row>span{width:58px;color:var(--muted);font-size:12px}
#dnPouch select,#dnPouch .row input{background:#14171c;border:1px solid var(--line);border-radius:6px;color:var(--text);font:12.5px system-ui;padding:3px 4px}
#dnPouch .row input{width:52px}
#dnPouch .go{all:unset;cursor:pointer;margin-left:auto;padding:4px 12px;border-radius:7px;background:var(--accent);color:var(--accent-ink);font:600 12.5px system-ui}
#dnPouch .go:hover{background:var(--gold2)}#dnPouch .note{padding:4px 12px 0;color:var(--muted);font-size:11.5px}
.dnGift{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:12px;color:var(--text);font:13.5px var(--font-body),system-ui}
.dnGift svg{width:22px;height:22px;color:#f0c75e;flex:none}.dnGift b{color:var(--gold2)}
.dnGift button{all:unset;cursor:pointer;margin-left:auto;padding:4px 12px;border-radius:7px;background:var(--accent);color:var(--accent-ink);font:600 12.5px system-ui}`;

let el = null;
let who = null; // the actor whose pouch is open
let editing = false;

const sayCoins = (coin, n) => `${n} ${NAME[coin]}`;
const purse = (A) => coinsOf(A.c, A.st && A.st.sh);
// the other characters in the party, who can be given coins
const others = (A) => (TABLE.V.tokens || []).filter((t) => t.k === 'p' && t.id !== A.t.id && t.nm);

function build() {
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  el = document.createElement('div');
  el.id = 'dnPouch';
  el.setAttribute('role', 'dialog');
  el.hidden = true;
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  document.body.append(el);
}

/** Open (or close) the pouch of this character. */
export function openPouch(A) {
  if (!el) build();
  if (!el.hidden && who && who.t.id === A.t.id) return close();
  who = A;
  editing = false;
  draw();
  el.hidden = false;
  import('../../ui/float-win.js').then((m) => m.floatWin(el, 'pouch', { handle: '.hd' })).catch(() => {}); // E: drag and size
}
function close() {
  if (el) el.hidden = true;
  who = null;
}

function draw() {
  const A = who && (BAR.actor() && BAR.actor().t.id === who.t.id ? BAR.actor() : who);
  if (!A) return;
  who = A;
  const c = purse(A);
  const mates = others(A);
  const opt = (k) => `<option value="${k}">${NAME[k]}</option>`;
  el.innerHTML = `<div class="hd">${ICONS.coin}<span class="sp">${esc(A.t.nm || 'Your')}’s coins</span>` +
    `<button type="button" class="ed${editing ? ' on' : ''}" title="${editing ? 'Save the coins' : 'Set the coins by hand'}">${editing ? '✓' : '✎'}</button><button type="button" class="x" title="Close (Esc)">×</button></div>` +
    `<div class="cs">${ORDER.map((k) => `<div class="c"><i style="background:${TINT[k]}"></i>${editing ? `<input type="number" min="0" step="1" data-k="${k}" value="${c[k]}" aria-label="${NAME[k]}">` : `<b>${c[k]}</b>`}<small>${k}</small></div>`).join('')}</div>` +
    `<div class="tot">All of it comes to <b>${+coinTotalGp(c).toFixed(2)} gp</b></div>` +
    `<div class="row"><span>Change</span><input type="number" min="1" step="1" value="1" class="xn" aria-label="How many"><select class="xf">${ORDER.map(opt).join('')}</select>into<select class="xt">${ORDER.map(opt).join('')}</select><button type="button" class="go xgo">Change</button></div>` +
    (mates.length ? `<div class="row"><span>Give</span><input type="number" min="1" step="1" value="1" class="gn" aria-label="How many"><select class="gc">${ORDER.map(opt).join('')}</select>to<select class="gt">${mates.map((t) => `<option value="${esc(t.id)}">${esc(t.nm)}</option>`).join('')}</select><button type="button" class="go ggo">Give</button></div>` : '') +
    '<p class="note">1 pp = 10 gp = 20 ep = 100 sp = 1000 cp</p>';
  el.querySelector('.xt').value = 'sp';
  el.querySelector('.xf').value = 'gp';
  if (mates.length) el.querySelector('.gc').value = 'gp';
}

function setCoins(A, coins) {
  BAR.patch(A, (sh) => (sh.coins = coins));
}

function onClick(e) {
  const A = who;
  if (!A) return;
  if (e.target.closest('.x')) return close();
  if (e.target.closest('.ed')) {
    if (editing) {
      const c = {};
      for (const i of el.querySelectorAll('.cs input')) c[i.dataset.k] = Math.max(0, Math.floor(+i.value || 0));
      setCoins(A, c);
      if (B.role === 'dm') logLine(A.t, [[A.t.nm, 1], [' — the DM set their coins']]);
    }
    editing = !editing;
    return draw();
  }
  if (e.target.closest('.xgo')) {
    const n = Math.floor(+el.querySelector('.xn').value || 0);
    const from = el.querySelector('.xf').value;
    const to = el.querySelector('.xt').value;
    const next = exchange(purse(A), from, to, n);
    if (!next) return TABLE.toast(from === to ? 'Pick two different coins.' : purse(A)[from] < n ? `Not enough ${NAME[from]}.` : 'That doesn’t come out in whole coins.');
    setCoins(A, next);
    TABLE.toast(`Changed ${sayCoins(from, n)} into ${NAME[to]}.`);
    return draw();
  }
  if (e.target.closest('.ggo')) {
    const n = Math.floor(+el.querySelector('.gn').value || 0);
    const coin = el.querySelector('.gc').value;
    const to = el.querySelector('.gt').value;
    if (!giveCoins(purse(A), {}, coin, n)) return TABLE.toast(n > 0 ? `Not enough ${NAME[coin]}.` : 'How many?');
    if (B.role === 'dm') give(A.t, TABLE.tokById(to), coin, n);
    else B.toDm({ t: 'coins', to, coin, n });
    TABLE.toast(`You gave ${sayCoins(coin, n)}.`);
    setTimeout(draw, 300);
  }
}

// ---- the DM table: moving coins between two party tokens
function logLine(t, text) {
  if (PL.dm && PL.dm.logEntry) PL.dm.addLog(PL.dm.logEntry({ kind: 'other', who: whoOf(t.id), text }));
}
const tokCoins = (t) => coinsOf(DM.charOf ? DM.charOf(t) : null, t.sh);
function give(from, to, coin, n) {
  if (!from || !to || to.k !== 'p' || from.id === to.id) return false;
  const r = giveCoins(tokCoins(from), tokCoins(to), coin, n);
  if (!r || !DM.applySheet) return false;
  DM.applySheet(from, { ...sheetState(from.sh), coins: r.from });
  DM.applySheet(to, { ...sheetState(to.sh), coins: r.to });
  logLine(from, [[from.nm || 'Someone', 1], [' gave '], [to.nm || 'someone', 1], [` ${sayCoins(coin, n)}`]]);
  const { RS, rsTo } = TABLE;
  if (RS && RS.on && rsTo) for (const p of RS.pl.values()) if (p.on && p.tok === to.id) rsTo(p, { t: 'coins', from: String(from.nm || 'Someone').slice(0, 64), coin, n });
  if (who && (who.t.id === from.id || who.t.id === to.id)) setTimeout(draw, 50);
  return true;
}
/** The DM table: a player gave coins (`coins` UP). */
export function giftFrom(p, d) {
  const from = p && p.tok && TABLE.tokById(p.tok);
  if (!give(from, TABLE.tokById(d.to), d.coin, d.n)) TABLE.toast(`${(from && from.nm) || 'A player'} couldn’t give those coins.`);
}
/** A player's page: someone gave them coins (`coins` DOWN). */
/** TM1.20.0 (E): the DM gave this player an item (Give item): a card in the dock. */
export function gotItem(m) {
  gotCoins({ ...m, item: 1 });
}
export function gotCoins(m) {
  const card = document.createElement('div');
  card.className = 'dnGift';
  if (!document.getElementById('dnPouchCss')) {
    const st = document.createElement('style');
    st.id = 'dnPouchCss';
    st.textContent = CSS;
    document.head.append(st);
  }
  card.innerHTML = m.item ? `${ICONS.coin}<span>The DM has given you ${esc(m.q > 1 ? m.q + ' × ' + m.n : /^[aeiou]/i.test(m.n) ? 'an ' + m.n : 'a ' + m.n)}</span><button type="button" class="plMain" title="OK">OK</button>` : `${ICONS.coin}<span><b>${esc(m.from)}</b> has given you ${esc(sayCoins(m.coin, m.n))}</span><button type="button" class="plMain" title="OK">OK</button>`;
  card.querySelector('button').addEventListener('click', () => card.remove());
  dock(card);
  if (el && !el.hidden) setTimeout(draw, 400);
}
