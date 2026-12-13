// TM1.25.3 (Hugh): the DM's own dice (Settings → Look, under Theme colour): colour, pattern and a picture, kept on this
// screen (tm1:dmDice). Every DM roll carries them (DM_WHO), so players see the DM's dice as the DM picked them.
import { TABLE } from '../table-api.js';
import { DM_WHO, PL, active, diePat, setDicePic, toPlayers } from './state.js';
import { diceHtml, diceClick, DICE_LOOK_CSS } from './dice-look.js';
import { shrinkDicePic } from '../../ui/dice-pic.js';
import { DM_COLOUR, PLAYER_COLOURS, isDicePattern } from '../../rules/players.js';
import { setTrayColour } from './tray.js';

const COLS = [[DM_COLOUR, 'Bronze'], ...PLAYER_COLOURS];

function apply(o) {
  if (COLS.some(([c]) => c === o.c)) DM_WHO.col = o.c;
  if (typeof o.pic === 'string') setDicePic('dm', o.pic);
  const pat = o.p === 'pic' ? (PL.pics.has('dm') ? 'pic' : 'plain') : isDicePattern(o.p) ? o.p : 'plain';
  if (pat === 'plain') delete DM_WHO.pat;
  else DM_WHO.pat = pat;
  setTrayColour(DM_WHO.col, diePat(DM_WHO));
}
function save() {
  const pic = PL.pics.get('dm');
  try {
    TABLE.prefs.setItem('dmDice', JSON.stringify({ c: DM_WHO.col, p: DM_WHO.pat || 'plain', ...(pic ? { pic } : {}) }));
  } catch {
    // too big for this browser's storage: kept for this session
  }
}
const sendPic = () => active() && toPlayers({ t: 'dicepic', id: 'dm', d: PL.pics.get('dm') || null });

let loaded = false;
/** The DM's saved dice, once, as the table starts. */
export function dmDiceLoad() {
  if (loaded) return;
  loaded = true;
  try {
    apply(JSON.parse(TABLE.prefs.getItem('dmDice') || '{}') || {});
  } catch {
    // nothing saved
  }
}

/** The Your dice rows in the DM's Settings → Look, under Theme colour. */
export function dmDiceRows() {
  dmDiceLoad();
  const th = document.getElementById('dmTheme');
  if (!th || document.getElementById('dmDice')) return;
  const css = document.createElement('style');
  css.textContent = DICE_LOOK_CSS + '#dmDice .sHead{margin-top:12px}';
  document.head.append(css);
  const box = document.createElement('div');
  box.id = 'dmDice';
  const draw = () => (box.innerHTML = diceHtml({ col: DM_WHO.col, pat: DM_WHO.pat || 'plain', pic: PL.pics.get('dm') || '', cols: COLS }));
  box.addEventListener('click', (e) => {
    const d = diceClick(e);
    if (!d) return;
    if (d.col || d.pat) {
      apply({ c: d.col || DM_WHO.col, p: d.pat || DM_WHO.pat || 'plain' });
      save();
      return draw();
    }
    if (d.pic === 'rm') {
      setDicePic('dm', null);
      apply({ c: DM_WHO.col, p: DM_WHO.pat === 'pic' ? 'plain' : DM_WHO.pat });
      save();
      sendPic();
      return draw();
    }
    const f = document.createElement('input');
    f.type = 'file';
    f.accept = 'image/*';
    f.onchange = async () => {
      const pic = await shrinkDicePic(f.files[0]);
      if (!pic) return TABLE.toast('That picture couldn’t be read.', true);
      setDicePic('dm', pic);
      apply({ c: DM_WHO.col, p: 'pic' });
      save();
      sendPic();
      draw();
    };
    f.click();
  });
  draw();
  th.after(box);
}
