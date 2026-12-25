// @ts-check
// The dnd plug-in on a remote player's page: their own character sheet (the Sheet button on their toolbar),
// sending the character they brought on the join card, and the opportunity attack prompt. The DM table keeps the
// sheet's state; this page shows it, rolls with the play plug-in's dice and asks the DM for changes.
import { game, net, ui } from '../table-api.js';
import { opportunity, opportunitySpell } from './action-bar.js';
import { CLS } from '../../rules/blocks/cls.js';
import { loadLive, dock, PL } from '../play/index.js';
import { blankCharacter, sheetState } from '../../rules/character.js';
import { addStyle } from './style.js';
import { attachTips } from './tips.js';
import { mountSheet } from './sheet.js';
import { mountEditor } from './sheet-edit.js';
import { sideWrap } from '../../ui/side-panel.js';
import { iconSvg } from '../../ui/icons.js';
import { esc } from '../../ui/html.js';

const ME = { c: null, st: null, got: false };
let btn = null;
let pane = null;
let sheetUi = null;
let latest = null;
const pend = { at: 0, timer: 0 }; // { hp, thp } sent to the DM table and not yet seen in its answer
let editing = false;
let shell = null;
/** The header's pencil shows while the sheet has its menu (not while editing or before a character arrives). */
const penSync = () => shell && (shell.acts.querySelector('.sheetPen').hidden = !pane.querySelector('.dnSheet .hdr>[data-f=menu]'));

export function playerStart(DN) {
  addStyle();
  attachTips();
  btn = DN.btn;
  pane = document.createElement('div');
  pane.id = 'dnSheetP';
  pane.hidden = true;
  pane.setAttribute('role', 'dialog');
  pane.setAttribute('aria-label', 'Character sheet');
  document.body.append(pane);
  // the Sheet is a right-hand menu like the others: the same shell, background and ×; its edit pencil sits
  // left of the × and opens the sheet's own menu (Edit sheet, New PDF, Save as file)
  shell = sideWrap(pane, { title: 'Character sheet', icon: 'user', btns: () => [btn, document.querySelector('#hudBtns [data-p="sheet"]')], close: () => toggle(false) });
  const pen = document.createElement('button');
  pen.type = 'button';
  pen.className = 'sheetPen';
  pen.title = 'Edit sheet, New PDF, Save as file';
  pen.setAttribute('aria-label', 'Sheet menu');
  pen.innerHTML = iconSvg('edit', 16);
  pen.hidden = true;
  pen.onclick = () => pane.querySelector('.dnSheet .hdr>[data-f=menu]')?.click();
  shell.acts.append(pen);
  if (DN.sheet) message(DN.sheet);
  // what lasts on them or is worn changes their numbers: the open sheet follows (a token's news comes apart from the sheet's)
  let was = '';
  setInterval(() => {
    const t = !pane.hidden && sheetUi && ME.c ? mine() : null;
    const now = t ? [t.cond, t.wear].join('|') : was;
    if (now === was) return;
    was = now;
    sheetUi.update(ME.c, ME.st);
  }, 400);
}

export function message(m) {
  if (m.t === 'sheet') {
    ME.c = m.c;
    ME.st = { hp: 0, hpMax: 0, thp: 0, ...(m.st || {}), sh: sheetState(m.st && m.st.sh) };
    // HP changed here and not yet answered by the DM table is kept over an older sheet still on its way, so
    // the next change starts from it (damage straight after Temp HP once used the old temporary HP)
    let kept = false;
    for (const k of ['hp', 'thp']) {
      if (!(k in pend)) continue;
      if (ME.st[k] === pend[k] || Date.now() - pend.at > 3000) delete pend[k];
      else {
        ME.st[k] = pend[k];
        kept = true;
      }
    }
    latest = m;
    if (kept) { // if the DM table really did change it, its value wins once the wait is over
      clearTimeout(pend.timer);
      pend.timer = setTimeout(() => message(latest), 3100);
    }
    ME.got = true;
    if (btn) btn.classList.toggle('hot', !!ME.c && ME.st.hp <= 0);
    // an open sheet is updated in place, not rebuilt, so an amount typed in the HP box (or an open section,
    // or advantage picked for the next roll) is not lost when the DM table's answer arrives
    if (!pane.hidden && !editing) {
      if (sheetUi && ME.c) sheetUi.update(ME.c, ME.st);
      else draw();
    }
    return;
  }
  if (m.t === 'oa') oaPrompt(m);
}

export function toggle(show) {
  const on = show === undefined ? pane.hidden : show;
  pane.hidden = !on;
  if (btn) btn.classList.toggle('on', on);
  if (on) draw();
}
const mine = () => game.tokById(net.RPS.tok);

function draw() {
  editing = false;
  if (!ME.c) {
    sheetUi = null;
    pane.innerHTML = `<div class="dnSheet"><h3>Your character</h3><p class="note">${ME.got ? 'No character sheet yet.' : 'Waiting for the DM table…'}</p>
<p>Bring your D&amp;D Beyond character: open it on D&amp;D Beyond, choose <b>Export PDF</b>, and upload the PDF here. Or fill in a sheet.</p>
<div class="foot"><button class="on" data-f="upload">Upload D&amp;D Beyond PDF…</button><button data-f="new">Fill in a sheet</button></div></div>`;
  } else {
    pane.innerHTML = '<div id="dnMine"></div>';
    const t = mine();
    sheetUi = mountSheet(pane.querySelector('#dnMine'), {
      c: ME.c, st: ME.st, who: 'player', colour: t && t.pc,
      secretDs: () => !(latest && latest.hr && latest.hr.ds === 1), // only the DM sees the marks (Settings → Rules)
      // conditions and inspiration on the sheet's header
      tok: mine, condMap: () => game.CONDMAP, now: () => (PL.ck ? PL.ck.s : 0),
      setCond: (k, on) => {
        const me = mine();
        if (me) net.rpSend({ t: 'act', k: 'cond', id: me.id, c: k, on: on ? 1 : 0 });
      },
      insp: () => {
        const me = mine();
        return { has: !!(me && me.insp), armed: !!PL.useInsp, toggle: () => document.getElementById('plInsp') && document.getElementById('plInsp').click() };
      },
      roll: async (req) => (await loadLive()).playerRoll(req),
      set: (patch) => {
        // shown at once; the DM table's answer follows
        if (patch.sh) ME.st.sh = sheetState({ ...ME.st.sh, ...patch.sh });
        if (patch.hp !== undefined) ME.st.hp = pend.hp = patch.hp;
        if (patch.thp !== undefined) ME.st.thp = pend.thp = patch.thp;
        if (patch.hp !== undefined || patch.thp !== undefined) pend.at = Date.now();
        sheetUi.update(ME.c, ME.st);
        net.rpSend({ t: 'chset', ...(patch.hp !== undefined ? { hp: patch.hp } : {}), ...(patch.thp !== undefined ? { thp: patch.thp } : {}), ...(patch.sh ? { sh: ME.st.sh } : {}) });
      },
      edit: () => edit(ME.c),
      upload: () => pick(),
      save: () => {
        import('./import.js').then(({ characterFileText }) => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([characterFileText(ME.c)], { type: 'application/json' }));
          a.download = ME.c.nm.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.character.json';
          a.click();
        });
      },
      note: (txt) => txt && ui.toast(txt, true),
    });
  }
  penSync();
  pane.onclick = (e) => {
    const f = e.target.closest('[data-f]');
    if (!f || ME.c) return;
    if (f.dataset.f === 'upload') pick();
    if (f.dataset.f === 'new') edit(blankCharacter((mine() && mine().nm) || 'My character'));
  };
}
function edit(c) {
  editing = true;
  pane.innerHTML = '<div id="dnEdit"></div>';
  penSync();
  mountEditor(pane.querySelector('#dnEdit'), c, {
    save: (nc) => {
      net.rpSend({ t: 'char', c: nc, ed: 1 }); // an edit, not a level-up (the play state stays)
      ME.c = nc;
      draw();
    },
    cancel: () => draw(),
  });
}
function pick() {
  const f = document.createElement('input');
  f.type = 'file';
  f.accept = 'application/pdf,.pdf,application/json,.json';
  f.onchange = async () => {
    const file = f.files[0];
    if (!file) return;
    try {
      const { readCharacterFile, askOverwrite } = await import('./import.js');
      const c = await readCharacterFile(file);
      if (ME.c && ME.c.nm.toLowerCase() === c.nm.toLowerCase() && !(await askOverwrite(pane, c.nm))) return;
      net.rpSend({ t: 'char', c });
      ME.c = c;
      ui.toast(`${c.nm}: sheet sent to the DM.`, true);
      draw();
    } catch (e) {
      ui.toast(e.message || 'That file couldn’t be read.', true);
    }
  };
  f.click();
}

// an enemy is leaving this player's reach: make an opportunity attack? (only a prompt: they can always say no)
let oaEl = null;
function oaPrompt(m) {
  if (!ME.c || sheetState(ME.st && ME.st.sh).r) return;
  const melee = ME.c.atk.find((w) => w.hit !== null && !/range|bolt|blast|ray/i.test(w.n + ' ' + w.notes)) || ME.c.atk.find((w) => w.hit !== null);
  if (!oaEl) {
    oaEl = document.createElement('div');
    oaEl.id = 'dnOa';
    document.body.append(oaEl);
  }
  dock(oaEl);
  oaEl.innerHTML = `<h3>${esc(m.nm)} is leaving your reach</h3><div>Make an <span class="dnRule" data-rule="opportunity attack">opportunity attack</span>? It uses your reaction.</div>
<div class="row">${melee ? `<button class="primary" data-oa="1">Attack with ${esc(melee.n)}</button>` : ''}${CLS.read && CLS.read.oaSpell && CLS.read.oaSpell(ME.c) ? `<button data-oa="2" title="${esc(CLS.read.oaSpell(ME.c))}: a spell that takes an action and targets only it">Cast a spell</button>` : ''}<button data-oa="0">Let it go</button></div>`;
  oaEl.hidden = false; // no time limit; the dock nudges until answered
  oaEl.onclick = (e) => {
    const b = e.target.closest('[data-oa]');
    if (!b) return;
    oaEl.hidden = true;
    if (b.dataset.oa === '2') return void (opportunitySpell(m) || ui.toast('No spell ready that takes an action and targets one creature.', true));
    if (b.dataset.oa !== '1') return;
    // through the Action bar, so the DM decides the hit (A3) and Roll damage follows his verdict
    if (!opportunity(m)) ui.toast('No melee attack on your sheet to make it with.', true);
    if (sheetUi && !pane.hidden) setTimeout(() => sheetUi.update(ME.c, ME.st), 300);
  };
}

