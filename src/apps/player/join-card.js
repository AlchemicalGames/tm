// The join card: who they are playing (a character from the DM's saved game, or a name), their picture, dice colour and
// pattern, and the token look (join-look.js).
import { joinLook } from './join-look.js';
import { RPS, later } from './state.js';
import { rpShowCard, rpStat } from './status.js';
import { RP } from '../table/net-link.js';
import { iconSvg } from '../../ui/icons.js';
import { sfxCtx } from '../table/sound/mixer.js';
import { $ } from '../table/table.js';
import { KIND, mkEl, tokInitials } from '../table/tokens/kinds.js';
import { newPlayerId } from '../../net/peer.js';
import { DICE_PATTERNS, firstFree, isDicePattern, isPlayerColour, PLAYER_COLOURS } from '../../rules/players.js';
import { dieSVG } from '../../plugins/play/dice-art.js';
// the character form: name + optional picture, cropped to a circle (drag to move it), 256\u00d7256, under 100 KB
export function rpForm() {
  rpShowCard(true);
  rpStat('');
  const nm = $('rpName'),
    cv = $('rpPrev'),
    g = cv.getContext('2d'),
    P = { img: null, s: 1, ox: 0, oy: 0 };
  const out = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    if (P.img) x.drawImage(P.img, P.ox, P.oy, P.img.naturalWidth * P.s, P.img.naturalHeight * P.s);
    return c;
  };
  const prev = () => {
    g.clearRect(0, 0, 220, 220);
    if (!P.img) {
      g.fillStyle = '#fff8ea';
      g.font = '700 88px "IBM Plex Sans",system-ui,sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tokInitials(nm.value || '?'), 110, 116);
      return;
    }
    g.drawImage(out(), 0, 0, 220, 220);
  };
  const clamp = () => {
    const w = P.img.naturalWidth * P.s,
      h = P.img.naturalHeight * P.s;
    P.ox = Math.min(0, Math.max(256 - w, P.ox));
    P.oy = Math.min(0, Math.max(256 - h, P.oy));
  };
  nm.oninput = () => {
    if (!P.img) prev();
  };
  $('rpPick').onclick = () => $('rpFile').click();
  $('rpNoPic').onclick = () => {
    P.img = null;
    $('rpNoPic').hidden = true;
    $('rpPicHint').textContent = 'It shows inside your round token.';
    prev();
  };
  $('rpFile').onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) {
      rpStat('Please choose a PNG, JPG or WebP picture.', true);
      return;
    }
    const u = URL.createObjectURL(f),
      im = new Image();
    im.onload = () => {
      P.img = im;
      P.s = Math.max(256 / im.naturalWidth, 256 / im.naturalHeight);
      P.ox = (256 - im.naturalWidth * P.s) / 2;
      P.oy = (256 - im.naturalHeight * P.s) / 2;
      $('rpNoPic').hidden = false;
      $('rpPicHint').textContent = 'Drag the picture to move it in the circle.';
      rpStat('');
      prev();
    };
    im.onerror = () => rpStat('That picture couldn\u2019t be read. Try another one.', true);
    im.src = u;
  };
  let dg = null;
  cv.onpointerdown = (e) => {
    if (!P.img) return;
    cv.setPointerCapture(e.pointerId);
    dg = { x: e.clientX, y: e.clientY, ox: P.ox, oy: P.oy };
  };
  cv.onpointermove = (e) => {
    if (!dg) return;
    const k = 256 / cv.getBoundingClientRect().width;
    P.ox = dg.ox + (e.clientX - dg.x) * k;
    P.oy = dg.oy + (e.clientY - dg.y) * k;
    clamp();
    prev();
  };
  cv.onpointerup = cv.onpointercancel = () => {
    dg = null;
  };
  const enc = () => {
    if (!P.img) return null;
    const c = out();
    for (const q of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      let d = c.toDataURL('image/webp', q);
      if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', q);
      if (d.length <= 136000) return d;
    }
    return null;
  };
  $('rpJoin').onclick = () => {
    const n = nm.value.replace(/\s+/g, ' ').trim().slice(0, 24);
    if (!n) {
      rpStat('Give your character a name.', true);
      nm.focus();
      return;
    }
    sfxCtx(); // the Join tap lets the browser play sound
    RPS.pid = newPlayerId();
    RPS.name = n;
    RPS.pic = RPS.tlook === 'ini' || RPS.tlook === 'cls' ? null : enc(); // only in Picture mode (join-look.js)
    RPS.claim = null;
    try {
      sessionStorage.setItem('tm1:rp-' + RP.code, JSON.stringify({ pid: RPS.pid, name: RPS.name, pic: RPS.pic, col: RPS.col, pat: RPS.pat }));
    } catch { /* nothing more to do */ }
    later.connect();
  };
  nm.onkeydown = (e) => {
    if (e.key === 'Enter') $('rpJoin').click();
  };
  rpColours();
  prev();
  joinLook(); // Your token and Theme colour
  // first who they're playing (a D&D Beyond character, one from before, or just a name), then their look and dice
  for (const b of document.querySelectorAll('#rpWho [data-who]')) b.onclick = () => rpWho(b.dataset.who);
  rpWho(RPS.who || '');
  RPS.claim = null;
  RPS.ended = false;
  rpRoster(RPS.roster);
  later.lobby();
}
/** the join card's first step. 'ddb' (the dnd plug-in fills #rpWhoDdb and shows the rest once a character is
 *  read), 'saved' (the list; picking one joins), 'name' (just a name, then the look and dice), or '' (nothing picked). */
export function rpWho(choice) {
  RPS.who = choice;
  for (const b of document.querySelectorAll('#rpWho [data-who]')) b.setAttribute('aria-checked', String(b.dataset.who === choice));
  $('rpWhoDdb').hidden = choice !== 'ddb';
  $('rpChars').hidden = choice !== 'saved' || !RPS.roster.length;
  const named = choice === 'name' || (choice === 'ddb' && !!RPS.ddbReady);
  $('rpNameBox').hidden = !named;
  $('rpLook').hidden = !named;
  if (choice === 'name') setTimeout(() => $('rpName').focus(), 50);
  document.dispatchEvent(new CustomEvent('rp:who', { detail: choice }));
}
// characters from the DM's saved game. Picking one joins straight away as that character.
// the colour picker. Colours other players already have are greyed out; one is picked to start with.
export function rpColours(taken) {
  if (Array.isArray(taken)) RPS.taken = taken.filter(isPlayerColour);
  const box = $('rpColours');
  if (!box) return;
  const t = RPS.taken || [];
  if (!RPS.col || t.includes(RPS.col)) RPS.col = firstFree(t) || PLAYER_COLOURS[0][0];
  box.textContent = '';
  for (const [c, name] of PLAYER_COLOURS) {
    const b = mkEl('button', c === RPS.col ? 'on' : null);
    b.type = 'button';
    b.dataset.c = c;
    b.style.background = c;
    b.title = t.includes(c) ? name + ' (taken)' : name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(c === RPS.col));
    b.setAttribute('aria-label', b.title);
    b.disabled = t.includes(c);
    b.onclick = () => {
      RPS.col = c;
      rpColours();
    };
    box.append(b);
  }
  // a preview of their dice in the colour picked (the same flat dice as the tray)
  const prev = $('rpDicePrev');
  const look = RPS.pat === 'pic' && RPS.dpic ? RPS.dpic : RPS.pat; // their own picture
  if (prev) prev.innerHTML = dieSVG(20, 20, 64, RPS.col, look) + dieSVG(6, 6, 56, RPS.col, look);
  rpPatterns();
  const nm = (PLAYER_COLOURS.find(([c]) => c === RPS.col) || ['', ''])[1];
  const pn = RPS.pat && RPS.pat !== 'plain' ? ' ' + (DICE_PATTERNS.find(([k]) => k === RPS.pat) || ['', ''])[1].toLowerCase() : '';
  if ($('rpColName')) $('rpColName').textContent = nm ? nm + pn + ' dice' + (t.length ? ' · greyed-out colours are taken' : '') : '';
}
// dice patterns (any player can have any pattern), each shown as a small d6 in the player's colour
export function rpPatterns() {
  const box = $('rpPats');
  if (!box) return;
  if (!isDicePattern(RPS.pat) && !(RPS.pat === 'pic' && RPS.dpic)) RPS.pat = 'plain';
  box.textContent = '';
  for (const [k, name] of DICE_PATTERNS) {
    const b = mkEl('button', k === RPS.pat ? 'on' : null);
    b.type = 'button';
    b.dataset.p = k;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(k === RPS.pat));
    b.setAttribute('aria-label', name + ' dice');
    b.innerHTML = dieSVG(6, null, 34, RPS.col, k);
    b.onclick = () => {
      RPS.pat = k;
      rpColours();
    };
    box.append(b);
  }
  // or a picture of their own (it goes to the DM table once they've joined)
  const up = mkEl('button', RPS.pat === 'pic' ? 'on' : null);
  up.type = 'button';
  up.title = 'Upload a picture for your dice';
  up.setAttribute('aria-label', 'Upload a picture for your dice');
  // an upload picture and one short word, so it fits the tile like the patterns do
  up.innerHTML = RPS.dpic ? dieSVG(6, null, 34, RPS.col, RPS.dpic) : '<span class="rpPicUp"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg><small>Picture</small></span>';
  up.onclick = () => {
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = 'image/*';
    f.onchange = async () => {
      const { shrinkDicePic } = await import('../../ui/dice-pic.js');
      const d = await shrinkDicePic(f.files[0]);
      if (!d) return rpStat('That picture couldn’t be read.', true);
      RPS.dpic = d;
      RPS.pat = 'pic';
      rpColours();
    };
    f.click();
  };
  box.append(up);
}
export function rpRoster(list, taken, camp, nameOk = RPS.nameOk) {
  RPS.nameOk = !!nameOk;
  // "Just a name" only when the DM allows it (Screen settings)
  const nm = document.querySelector('#rpWho [data-who="name"]');
  if (nm) nm.hidden = !RPS.nameOk;
  if (!RPS.nameOk && RPS.who === 'name') rpWho('');
  if (taken) rpColours(taken);
  const h = document.querySelector('#rpCard h1');
  if (h && camp && camp.nm) {
    // the campaign's name and icon; the characters listed are this campaign's only
    h.innerHTML = iconSvg(camp.ic || 'swords', 22) + ' ';
    h.append('Joining: ' + camp.nm);
    h.dataset.camp = camp.nm;
  }
  RPS.roster = Array.isArray(list) ? list.filter((q) => q && typeof q.id === 'string').slice(0, 40) : [];
  const box = $('rpChars');
  if (!box) return;
  const L = box.querySelector('.rpChL');
  L.textContent = '';
  // the list shows when "A character from before" is picked; with none saved that choice is greyed out
  const saved = document.querySelector('#rpWho [data-who="saved"]');
  if (saved) {
    saved.disabled = !RPS.roster.length;
    $('rpSavedSub').textContent = RPS.roster.length ? `${RPS.roster.length} saved by the DM` : 'None saved yet';
    if (!RPS.roster.length && RPS.who === 'saved') rpWho('');
  }
  box.hidden = RPS.who !== 'saved' || !RPS.roster.length;
  for (const q of RPS.roster) {
    const b = mkEl('button', 'rpCh'),
      av = mkEl('span', 'rpAv');
    av.style.background = q.col || KIND.p.col;
    if (typeof q.pic === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(q.pic)) {
      const im = document.createElement('img');
      im.src = q.pic;
      im.alt = '';
      av.append(im);
    } else av.textContent = tokInitials(q.nm);
    const nmEl = mkEl('span', 'rpChN', q.nm || 'Character');
    if (typeof q.sub === 'string' && q.sub) nmEl.append(mkEl('small', null, q.sub)); // "Warlock 4" for a saved character
    b.append(av, nmEl);
    b.title = 'Play as ' + q.nm;
    b.onclick = () => {
      sfxCtx();
      RPS.claim = q.id;
      RPS.name = String(q.nm || 'Player').slice(0, 24);
      RPS.pic = null;
      RPS.pid = newPlayerId();
      try {
        sessionStorage.setItem('tm1:rp-' + RP.code, JSON.stringify({ pid: RPS.pid, name: RPS.name, pic: null }));
      } catch { /* nothing more to do */ }
      later.connect();
    };
    L.append(b);
  }
}
