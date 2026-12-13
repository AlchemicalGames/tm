// TM1.25.3 (Hugh): "Your dice" in Settings, on a player's screen and the DM's: the colour, the pattern (a small d6 in
// each) and a picture of their own, with a d20 and a d6 to show how they look. The same choices as a player's join card.
import { dieSVG } from './dice-art.js';
import { DICE_PATTERNS, PLAYER_COLOURS } from '../../rules/players.js';

/** The section as HTML. o: { col, pat ('plain', a pattern or 'pic'), pic (a data URL or ''), taken (other players' colours), cols ([colour, name] list) }. */
export function diceHtml(o) {
  const cols = o.cols || PLAYER_COLOURS;
  const taken = o.taken || [];
  const pat = o.pat === 'pic' && !o.pic ? 'plain' : o.pat || 'plain';
  const look = pat === 'pic' ? o.pic : pat;
  const sw = cols.map(([c, n]) => {
    const t = taken.includes(c) && c !== o.col;
    return `<button type="button" data-dc="${c}" role="radio" aria-checked="${c === o.col}" class="dlC${c === o.col ? ' on' : ''}" title="${n}${t ? ' (taken)' : ''}" aria-label="${n}" style="background:${c}"${t ? ' disabled' : ''}></button>`;
  }).join('');
  const pats = DICE_PATTERNS.map(([k, n]) => `<button type="button" data-dp="${k}" role="radio" aria-checked="${k === pat}" class="dlP${k === pat ? ' on' : ''}" title="${n}" aria-label="${n} dice">${dieSVG(6, null, 26, o.col, k)}</button>`).join('') +
    (o.pic ? `<button type="button" data-dp="pic" role="radio" aria-checked="${pat === 'pic'}" class="dlP${pat === 'pic' ? ' on' : ''}" title="Your picture" aria-label="Your picture">${dieSVG(6, null, 26, o.col, o.pic)}</button>` : '');
  return `<h4 class="sHead">Your dice</h4><div class="dlPrev" aria-hidden="true">${dieSVG(20, 20, 40, o.col, look)}${dieSVG(6, 6, 34, o.col, look)}</div>
<div class="dlL" id="dlColL">Colour</div><div class="dlRow" role="radiogroup" aria-labelledby="dlColL">${sw}</div>
<div class="dlL" id="dlPatL">Pattern</div><div class="dlRow" role="radiogroup" aria-labelledby="dlPatL">${pats}</div>
<div class="setRow dlUp"><button type="button" data-pic="up">Upload a picture</button>${o.pic ? '<button type="button" data-pic="rm">Remove picture</button>' : ''}</div>`;
}

export const DICE_LOOK_CSS = `.dlPrev{display:flex;gap:6px;align-items:center;margin:4px 4px 6px}.dlL{margin:4px 4px 3px;font-size:11.5px;color:var(--muted)}
.dlRow{display:flex;flex-wrap:wrap;gap:6px;margin:0 4px 7px}.dlRow>button{all:unset;box-sizing:border-box;cursor:pointer;border-radius:6px}
.dlRow>.dlC{width:22px;height:22px;border:2px solid #14110c;box-shadow:0 0 0 1px var(--line)}.dlRow>.dlC:disabled{opacity:.25;cursor:not-allowed}
.dlRow>.dlP{padding:1px;border:1px solid var(--line);line-height:0}.dlRow>button.on{box-shadow:0 0 0 2px #14110c,0 0 0 4px var(--accent)}.dlUp{margin:2px 4px 8px}`;

/** What a click in the section picked: { col }, { pat } or { pic: 'up' | 'rm' }; null for anything else. */
export function diceClick(e) {
  const c = e.target.closest('[data-dc]');
  if (c && !c.disabled) return { col: c.dataset.dc };
  const p = e.target.closest('[data-dp]');
  if (p) return { pat: p.dataset.dp };
  const u = e.target.closest('[data-pic]');
  if (u) return { pic: u.dataset.pic };
  return null;
}
