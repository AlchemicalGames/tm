// @ts-check
// The class section at the right of the action bar's top row: one class shows its icon (the subclass's once the
// sheet names one), level and subclass or class name; several show icons and levels, highest first. Hover shows the
// sheet's class text. Loads with the first character that has a class (action-bar.js), so no first download grows.
import { classLevels } from '../../rules/class-levels.js';
import { classIcon } from './icons-class.js';
import { esc } from '../../ui/html.js';

// the HP and movement bars fill the row up to the section (HP 3 parts to movement's 2); a wider section (several
// classes) squeezes them down to their least, then cuts the names short
const CSS = `#dnStat.hasCls .hp{flex:3 1 0}#dnStat.hasCls .mv{flex:2 1 0}#dnStat.hasCls .hp .tr{min-width:70px}#dnStat.hasCls .mv .tr{min-width:50px}#dnStat.hasCls .hp,#dnStat.hasCls .mv{min-width:auto}
#dnStat .cls{flex:0 1 auto;overflow:hidden;margin-left:10px;display:flex;align-items:center;gap:5px;color:var(--hi);font-weight:600;white-space:nowrap;min-width:0}
#dnStat .cls svg{width:15px;height:15px;flex:none}#dnStat .cls .nm{color:var(--text);font-weight:400;overflow:hidden;text-overflow:ellipsis;max-width:140px}#dnStat .cls .sl{color:var(--muted);font-weight:400}`;
let styled = false;

/** The section's HTML for a character (`c.cls`, `c.lvl`), or '' when it has no class. */
export function classHTML(c) {
  const L = classLevels(c && c.cls, c && c.lvl);
  if (!L.length) return '';
  if (!styled && typeof document !== 'undefined') {
    styled = true;
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
  }
  const tip = esc(String(c.cls));
  const inner = L.length === 1
    ? `${classIcon(L[0].k, L[0].sub)}${L[0].lvl} <span class="nm">${esc(L[0].sub || L[0].n)}</span>`
    : L.map((x) => `${classIcon(x.k, x.sub) || esc(x.n)}${x.lvl}`).join(' <span class="sl">/</span> ');
  return `<span class="split"></span><span class="cls" title="${tip}">${inner}</span>`;
}
