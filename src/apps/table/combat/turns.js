// Combat and the initiative queue: CB (read everywhere, written only by the game coordinator), the bar of turns across the
// top of every screen and the DM's initiative box.
import { mapScene } from '../../../engine/scene/index.js';
import { emit } from '../../../plugins/host.js';
import { mod } from '../../../core/ability.js';
import { monOf } from '../../../rules/monster-list.js';
import { V } from '../../../viewer/board.js';
import { nextFrame } from '../../../viewer/frame.js';
import { $ } from '../../../viewer/view.js';
import { game } from '../game-link.js';
import { RP, RPS, RS, partyLevels, partySees, rpInitPrompt, rpSend } from '../net-link.js';
import { screenLink } from '../screen-link.js';
import { tokById, tokPlayers } from '../screen/spell-areas.js';
import { scr } from '../screen/state.js';
import { toast } from '../screen/toast.js';
import { tvPlain } from '../tokens/draw.js';
import { KIND, mkEl, tokInitials } from '../tokens/kinds.js';
import { PICS, picKey } from '../tokens/pictures.js';


/* combat & the initiative tracker. Start combat (Tokens panel): remote players are asked for their
   initiative, party tokens at the table get a box on the DM screen, every monster/NPC rolls its own 1\u201320 plus Dexterity. Hidden
   monsters roll but stay out of the queue (and off every players' screen) until they're seen. A queue of round
   token icons across the top of every screen: whoever's turn it is on the left, larger; End turn sends them to the
   far right. Ties are settled at random once. Monsters placed or revealed mid-combat join where their number belongs. */
export const CB = { on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: new Map(), rx: null };
// CB is read everywhere; only the game coordinator writes it (src/game/turns.js has the rules). These ask it.
export const cbVis = (t) => partySees(t) ?? tokPlayers(t);
export const cbRemote = (id) => RS && [...RS.pl.values()].find((p) => p.tok === id);
export const cbDead = (t) => (t.cond || []).includes('dead');
/** What a monster or NPC adds to its initiative: its stat block's Dexterity modifier. */
const dexOf = (t) => {
  const m = t.k !== 'p' && monOf(t);
  return m && m.ab ? mod(m.ab[1] || 10) : 0;
};
/** Those who take turns: every creature, but not a marker a spell moves about (Spiritual Weapon). */
const inOrder = () => V.tokens.filter((t) => !t.sw);
/** A fight goes on wherever somebody of the party is, not on whatever level the DM looks at. */
const fighters = () => {
  const on = partyLevels() || new Set([mapScene.cur]);
  return inOrder().map((t) => ({ id: t.id, party: t.k === 'p', dead: cbDead(t), here: on.has(t.lv), seen: cbVis(t), hidden: !!t.hide, mod: dexOf(t) }));
};
export function cbStart() {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  game.dispatch({ type: 'startCombat', fighters: fighters() });
  toast(
    CB.need.size
      ? 'Combat started. Waiting for initiative rolls; type the table players\u2019 rolls in the box at the top.'
      : 'Combat started.',
  );
}
export const cbInsert = (entry) => game.dispatch({ type: 'insertTurn', entry });
export const cbInit = (tokenId, value) => game.dispatch({ type: 'setInitiative', tokenId, value });
/** The DM puts a number right, or delays the turn going on (game/turns.js changeInitiative). */
export const cbChange = (tokenId, value) => game.dispatch({ type: 'changeInitiative', tokenId, value });
export const cbStartNow = () => game.dispatch({ type: 'beginTurns' });
export function cbEndCombat() {
  game.dispatch({ type: 'endCombat' });
  toast('Combat over.');
}
/** The next turn. tokenId: only if it is that token's turn (a player ending their own). */
export const cbNext = (tokenId) => game.dispatch({ type: 'nextTurn', tokenId, out: V.tokens.filter((t) => t.k === 'p' && cbDead(t)).map((t) => t.id) });
/** The fight as it is kept with the session and in a saved game (null: none), and put back from there. */
export const cbKept = () => (CB.on ? { on: true, started: CB.started, round: CB.round, ord: CB.ord, pos: CB.pos, wait: CB.wait, need: [...CB.need.keys()] } : null);
export const cbRestore = (saved) => game.dispatch({ type: 'restoreTurns', saved, ids: inOrder().map((t) => t.id) });
// keep the queue in step with the map: gone tokens leave, new monsters roll, hidden ones join once seen
export function cbSync() {
  if (scr.ROLE === 'dm' && CB.on && V.loaded) game.dispatch({ type: 'syncTurns', fighters: fighters() });
}
/** The coordinator changed the queue: every screen shows it. */
export function cbShow(result) {
  if (result.type !== 'syncTurns') return cbChanged();
  screenLink.saveSession();
  cbRender();
}
export function cbChanged() {
  cbSync();
  cbRender();
  dispatchEvent(new Event('tm1:combat')); // the toolbar's combat button follows
  if (scr.ROLE === 'dm') {
    screenLink.saveSession(); // the fight is part of it; the other screens hear too
    if (!$('tokPanel').hidden) screenLink.renderTokPanel();
  }
}
// what every screen gets: the queue in turn order (current first), no hidden monsters, no numbers
export function cbPub() {
  if (!CB.on) return null;
  const n = CB.ord.length,
    q = [];
  if (CB.started)
    for (let k = 0; k < n; k++) {
      const e = CB.ord[(CB.pos + k) % n],
        t = tokById(e.id);
      if (t)
        q.push({
          id: t.id,
          nm: t.nm || '',
          k: t.k,
          col: t.col || null,
          pic: t.pic ? 1 : 0,
          mk: (picKey(t) || '').slice(3) || undefined,
        });
    }
  return { st: CB.started ? 1 : 0, r: CB.round, q, need: [...CB.need.keys()] };
}
export function cbRecv(c) {
  CB.rx = c || null;
  cbRender();
}
export function cbAv(e, big) {
  const d = mkEl('div', 'cbI' + (big ? ' cur' : ''));
  const K = KIND[e.k] || KIND.m,
    pic = PICS.get(e.id) || (e.mk && PICS.get('mp:' + e.mk));
  d.style.background = e.col || K.col;
  d.style.borderColor = K.ring;
  if (pic) {
    const im = document.createElement('img');
    im.src = pic;
    im.alt = '';
    d.append(im);
  } else {
    const tk = tokById(e.id); // the token's own initials (a player's pick), never a bracket
    d.append(mkEl('span', null, (tk && tk.lk && tk.lk.ini) || tokInitials(e.nm)));
  }
  d.title = e.nm;
  d.dataset.id = e.id;
  return d;
}
/** The DM's number on an icon: a click makes it a box to type another in. A lower one on the turn going on delays it. */
function numberOf(e, name, icon) {
  const b = mkEl('button', 'cbN', String(e.init));
  b.type = 'button';
  b.title = 'Change ' + (name || 'their') + '’s initiative (lower, on their own turn: they go later)';
  b.onclick = (ev) => {
    ev.stopPropagation();
    const box = mkEl('input', 'cbEd');
    box.type = 'number';
    box.min = -10;
    box.max = 60;
    box.value = e.init;
    box.setAttribute('aria-label', 'Initiative for ' + name);
    let open = true;
    const done = (keep) => {
      if (!open) return;
      open = false;
      const v = box.value;
      box.remove();
      if (keep) cbChange(e.id, v);
      cbRender();
    };
    box.onkeydown = (k) => {
      k.stopPropagation(); // the table's own keys
      if (k.key === 'Enter') done(true);
      if (k.key === 'Escape') done(false);
    };
    box.onblur = () => done(true);
    icon.after(box);
    box.select();
  };
  return b;
}
export function cbRender() {
  let B = $('cbBar');
  if (B && B.querySelector('.cbEd')) return; // a number is being typed: drawn again after it
  const dm = scr.ROLE === 'dm',
    P = dm ? cbPub() : CB.rx;
  if (!B) {
    B = mkEl('div');
    B.id = 'cbBar';
    document.body.appendChild(B);
  }
  // the in-person TV is just the map (physical minis and dice): no initiative bar
  const show = !!(P && (P.st || dm)) && !tvPlain();
  B.hidden = !show;
  document.body.classList.toggle('cbOn', show);
  if (RP) rpInitPrompt(P);
  if (!show) {
    B.textContent = '';
    if (dm) cbDlg(null);
    emit('cbRendered', null, B); // turn banners (play plug-in)
    return;
  }
  const before = new Map();
  if (!dm) for (const el of B.querySelectorAll('.cbI')) before.set(el.dataset.id, el.getBoundingClientRect().left);
  B.textContent = '';
  const row = mkEl('div', 'cbRow');
  if (P.st) {
    const rd = mkEl('div', 'cbRd', (dm ? '' : '') + 'Round ' + P.r);
    row.append(rd);
    P.q.forEach((e, k) => {
      const d = cbAv(e, k === 0);
      if (dm) {
        const E = CB.ord.find((q) => q.id === e.id);
        if (E) d.append(numberOf(E, e.nm, d));
      }
      row.append(d);
    });
    const cur = P.q[0];
    const nm = mkEl('div', 'cbNm', cur ? cur.nm + (dm || !RP || cur.id !== RPS.tok ? '' : ' (you)') : '');
    B.append(row, nm);
    if (dm) {
      const eb = mkEl('button', 'cbBtn', 'End turn');
      eb.title = 'End ' + (cur ? cur.nm : 'this') + '\u2019s turn';
      eb.onclick = () => cbNext();
      row.append(eb);
      if (CB.wait.length) {
        const w = mkEl('div', 'cbWait');
        w.append(mkEl('span', null, 'Hidden:'));
        for (const e of CB.wait.slice().sort((a, b) => b.init - a.init || b.tb - a.tb)) {
          const t = tokById(e.id);
          if (!t) continue;
          const a = cbAv({ id: t.id, nm: t.nm, k: t.k, col: t.col }, false);
          a.append(numberOf(e, t.nm, a));
          a.title = t.nm + ' (hidden, rolled ' + e.init + ')';
          w.append(a);
        }
        B.append(w);
      }
    } else if (RP && cur && cur.id === RPS.tok) {
      const eb = mkEl('button', 'cbBtn', 'End turn');
      eb.onclick = () => {
        rpSend({ t: 'endturn' });
        eb.disabled = true;
      };
      row.append(eb);
    }
  } else {
    row.append(mkEl('div', 'cbRd', 'Rolling initiative\u2026'));
    B.append(row);
  }
  if (dm) cbDlg(P);
  emit('cbRendered', P, B); // turn banners, the player's own ring, who is next (play plug-in)
  if (before.size && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    for (const el of B.querySelectorAll('.cbI')) {
      const x0 = before.get(el.dataset.id);
      if (x0 === undefined) continue;
      const dx = x0 - el.getBoundingClientRect().left;
      if (Math.abs(dx) > 1) {
        el.style.transition = 'none';
        el.style.transform = `translateX(${dx}px)`;
        nextFrame(() => {
          el.style.transition = 'transform .35s ease';
          el.style.transform = '';
        });
      }
    }
}
// DM: who still needs an initiative number (table players: type their roll; remote players: theirs comes in, or type it)
export function cbDlg(P) {
  let D = $('cbDlg');
  if (!P || !CB.need.size) {
    if (D) D.hidden = true;
    return;
  }
  if (!D) {
    D = mkEl('div');
    D.id = 'cbDlg';
    document.body.appendChild(D);
  }
  D.hidden = false;
  if (D.contains(document.activeElement)) return;
  D.textContent = '';
  D.append(mkEl('h3', null, 'Initiative'));
  for (const id of CB.need.keys()) {
    const t = tokById(id);
    if (!t) continue;
    const r = mkEl('div', 'cbNeed'),
      rp = cbRemote(id),
      inp = mkEl('input');
    inp.type = 'number';
    inp.min = -10;
    inp.max = 60;
    inp.placeholder = rp ? '\u2026' : 'roll';
    inp.setAttribute('aria-label', 'Initiative for ' + t.nm);
    inp.onkeydown = (e) => {
      if (e.key === 'Enter' && inp.value !== '') cbInit(id, inp.value);
    };
    inp.onchange = () => {
      if (inp.value !== '') cbInit(id, inp.value);
    };
    r.append(mkEl('span', null, t.nm + (rp ? ' (asked on their screen)' : '')), inp);
    D.append(r);
  }
  const a = mkEl('div', 'row');
  if (!CB.started) {
    const sn = mkEl('button', 'sm primary', 'Start now');
    sn.title = 'Start without the missing rolls; they join when their number comes in';
    sn.onclick = cbStartNow;
    a.append(sn);
  }
  const ec = mkEl('button', 'sm', 'End combat');
  ec.onclick = cbEndCombat;
  a.append(ec);
  D.append(a);
}
// the Start / End combat row at the top of the Tokens panel
export function cbPanelRow(P) {
  const r = mkEl('div', 'row');
  const b = mkEl('button', 'sm ' + (CB.on ? '' : 'primary'), CB.on ? 'End combat' : 'Start combat');
  b.onclick = () => {
    if (CB.on) cbEndCombat();
    else cbStart();
    screenLink.renderTokPanel();
  };
  r.append(
    b,
    mkEl(
      'span',
      'hint',
      CB.on
        ? CB.started
          ? 'Round ' + CB.round
          : 'Waiting for initiative\u2026'
        : 'Everyone rolls initiative; the turn order shows at the top of every screen.',
    ),
  );
  P.append(mkEl('h2', null, 'Combat'), r);
}
{
  const st = document.createElement('style');
  st.textContent = `
#cbBar{position:fixed;left:50%;top:10px;transform:translateX(-50%);width:max-content;z-index:8;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;font:13px var(--font-body),system-ui,sans-serif;color:var(--gold2);max-width:96vw}
body:not(.tv) #cbBar{top:64px}
#cbBar .cbRow{display:flex;align-items:center;gap:6px;background:rgba(20,22,28,.86);border:1px solid var(--line);border-radius:40px;padding:5px 10px;pointer-events:auto;overflow-x:auto;max-width:96vw}
#cbBar .cbRd{font-weight:600;white-space:nowrap;margin-right:4px;color:#c9c3b2}
#cbBar .cbI{position:relative;flex:none;width:34px;height:34px;border-radius:50%;border:2.5px solid #e8f5d8;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff8ea;font-weight:700;font-size:12px;box-shadow:0 0 0 1.5px #14110c}
#cbBar .cbI.cur{width:50px;height:50px;font-size:16px;box-shadow:0 0 0 2px #14110c,0 0 0 5px #f3c76a,0 0 14px #f3c76a;margin-right:6px}
#cbBar .cbI img{width:100%;height:100%;object-fit:cover}
#cbBar .cbN{position:absolute;left:50%;transform:translateX(-50%);bottom:0;background:#14110c;color:var(--gold2);font:inherit;font-size:11px;line-height:1;padding:2px 6px;border:0;border-radius:6px;cursor:pointer}#cbBar .cbI.cur .cbN{bottom:5px}#cbBar .cbN:hover{background:var(--accent);color:var(--accent-ink)}body.hudOn #cbBar .cbWait{margin-top:16px}#cbBar .cbEd{width:52px;flex:none;font:inherit;padding:4px 6px;border-radius:6px;border:1px solid var(--accent);background:var(--field);color:#fff}
#cbBar .cbNm{background:rgba(20,22,28,.86);border-radius:8px;padding:2px 10px;font-weight:600}
#cbBar .cbBtn{pointer-events:auto;font:600 13px var(--font-body),system-ui,sans-serif;padding:8px 14px;border-radius:20px;border:1px solid var(--accent);background:var(--accent);color:var(--accent-ink);cursor:pointer;white-space:nowrap;margin-left:6px}
#cbBar .cbWait{display:flex;align-items:center;gap:5px;opacity:.55;pointer-events:auto;font-size:12px}#cbBar .cbWait .cbI{width:24px;height:24px;font-size:9px}
#cbDlg{position:fixed;top:140px;left:50%;transform:translateX(-50%);z-index:9;background:var(--field);border:1px solid var(--line);border-radius:10px;padding:10px 14px;color:var(--text);font:13px var(--font-body),system-ui,sans-serif;min-width:260px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#cbDlg h3{margin:0 0 8px;font:600 15px Cinzel,Georgia,serif;color:var(--gold2)}#cbDlg .cbNeed{display:flex;align-items:center;gap:8px;justify-content:space-between;margin:4px 0}#cbDlg input{width:64px;font:inherit;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--field);color:#fff}
#cbDlg .row{display:flex;gap:6px;margin-top:8px}`;
  document.head.appendChild(st);
}
