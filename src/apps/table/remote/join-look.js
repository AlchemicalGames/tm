// TM1.25.0 (tm1.25.0-plan.md, mockup screen 6): the join card's step 2 gets "Your token" (Initials, the default, filled in
// from the character's name; Picture, today's character picture; or one of twelve class icons, all inside the blue ring)
// and, under Dice pattern, a Theme colour that recolours the card at once. The old colour row is now Dice colour (their
// dice and their name in the roll list). What they chose goes to the DM table once they are in (look message,
// player-2.js welcome) and is kept with their character.
import { RPS } from '../net-link.js';
import { tokInitials } from '../v63/index.js';
import { CLASS_ICONS, classIconSvg } from '../../../ui/class-icons.js';
import { setTheme, themeRow } from '../../../ui/play-look.js';

const CSS = `#rpCard .rpTok{display:flex;gap:14px;align-items:center}
#rpCard .tokPrev{width:64px;height:64px;border-radius:50%;background:#3b6fb0;box-shadow:0 0 0 3px #e8f5d8,0 0 0 5px #14110c;display:grid;place-items:center;font:700 22px var(--font-body);color:#fff8ea;flex:none}
#rpCard .tokPrev svg{width:38px;height:38px}
#rpCard .tokModes{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}
#rpCard .tokModes button{border-radius:999px;padding:4px 12px;font-size:12.5px;font-weight:600;color:var(--muted)}
#rpCard .tokModes button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
#rpCard #rpIni{width:72px;text-transform:uppercase;letter-spacing:.1em;font-weight:700}
#rpCard .icos{display:grid;grid-template-columns:repeat(6,36px);gap:5px}
#rpCard .icos button{width:36px;height:36px;padding:0;border-radius:50%;background:#3b6fb0;border:2px solid #e8f5d8;display:grid;place-items:center;color:#fff8ea}
#rpCard .icos button svg{width:20px;height:20px}#rpCard .icos button.on{box-shadow:0 0 0 2px #14110c,0 0 0 4px var(--gold2)}
#rpCard .icos[hidden],#rpCard #rpIniBox[hidden]{display:none}`;

/** Add Your token and Theme colour to the join card (once). */
export function joinLook() {
  const look = document.getElementById('rpLook');
  if (!look || document.getElementById('rpTokLbl')) return;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  const L = (RPS.look = RPS.look || { th: 'gold' });
  RPS.tlook = RPS.tlook || 'ini';
  const picLbl = look.querySelector('.picRow').previousElementSibling;
  const box = document.createElement('div');
  box.innerHTML = `<span class="sub" id="rpTokLbl">Your token</span><div class="rpTok"><div class="tokPrev" id="rpTokPrev" aria-hidden="true"></div><div>
<div class="tokModes" role="radiogroup" aria-labelledby="rpTokLbl"><button type="button" data-m="ini" role="radio">Initials</button><button type="button" data-m="pic" role="radio">Picture</button><button type="button" data-m="cls" role="radio">Class icon</button></div>
<div id="rpIniBox"><input type="text" id="rpIni" maxlength="3" autocomplete="off" spellcheck="false" aria-label="Your initials (1 to 3 letters)" title="1 to 3 letters"></div>
<div class="icos" id="rpCics" role="radiogroup" aria-label="Class icon" hidden>${CLASS_ICONS.map(([k, n]) => `<button type="button" data-c="${k}" role="radio" title="${n}" aria-label="${n}">${classIconSvg(k, 20)}</button>`).join('')}</div></div></div>`;
  look.insertBefore(box, picLbl);
  const ini = box.querySelector('#rpIni');
  const nameIn = document.getElementById('rpName');
  const show = () => {
    const m = RPS.tlook;
    for (const b of box.querySelectorAll('[data-m]')) b.classList.toggle('on', b.dataset.m === m), b.setAttribute('aria-checked', String(b.dataset.m === m));
    for (const b of box.querySelectorAll('[data-c]')) b.classList.toggle('on', b.dataset.c === L.cic);
    box.querySelector('#rpIniBox').hidden = m !== 'ini';
    box.querySelector('#rpCics').hidden = m !== 'cls';
    picLbl.hidden = look.querySelector('.picRow').hidden = m !== 'pic';
    box.querySelector('.tokPrev').hidden = m === 'pic';
    const auto = tokInitials((nameIn && nameIn.value) || RPS.name || '?');
    if (!ini.value || ini.dataset.auto === '1') (ini.value = auto === '?' ? '' : auto.slice(0, 3)), (ini.dataset.auto = '1');
    L.ini = m === 'ini' ? ini.value.trim().toUpperCase().slice(0, 3) : '';
    if (m !== 'cls') L.cic = m === 'pic' ? '' : L.cic && m === 'cls' ? L.cic : '';
    const prev = box.querySelector('.tokPrev');
    prev.innerHTML = m === 'cls' && L.cic ? classIconSvg(L.cic, 38) : '';
    if (m !== 'cls' || !L.cic) prev.textContent = L.ini || auto;
  };
  for (const b of box.querySelectorAll('[data-m]')) b.onclick = () => ((RPS.tlook = b.dataset.m), b.dataset.m === 'cls' && !L.cic && (L.cic = CLASS_ICONS[0][0]), show());
  for (const b of box.querySelectorAll('[data-c]')) b.onclick = () => ((L.cic = b.dataset.c), show());
  ini.oninput = () => ((ini.dataset.auto = ini.value ? '0' : '1'), show());
  if (nameIn) nameIn.addEventListener('input', show);
  const file = document.getElementById('rpFile');
  if (file) file.addEventListener('change', () => ((RPS.tlook = 'pic'), show())); // a picture chosen: Picture
  // Theme colour, under Dice pattern: the card (the whole screen) changes at once
  const after = document.getElementById('rpColName');
  const lbl = document.createElement('span');
  lbl.className = 'sub';
  lbl.id = 'rpThLbl';
  lbl.textContent = 'Theme colour';
  after.after(lbl, themeRow(L.th, (k) => ((L.th = k), setTheme(k))));
  show();
}

/** What goes to the DM table once they are in: their initials or class icon and their theme colour. */
export const lookMsg = () => (RPS.look ? { t: 'look', th: RPS.look.th || 'gold', ini: RPS.look.ini || '', cic: RPS.look.cic || '' } : null);
