// The Check map panel: what rules/space/map-check.js finds on every level. A click goes there and rings it; Ignore hides
// one for good (its id is kept in the map file, map.meta.checkIgnored). It never stops a save.
import { ed } from './state.js';
import { commit, edGo, lvHas, wholeMap } from '../session.js';
import { showMap } from './area.js';
import { showCount } from './check-button.js';
import { $ } from './page.js';
import { render } from './place.js';
import { view } from './scene.js';
import { lvLabel, lvNum } from './walls.js';
import { CHECK_FACTS } from '../../../engine/room-facts.js';
import { checkMap } from '../../../rules/space/map-check.js';
import { fillIcons } from '../../../ui/icons.js';

const HEADS = { mistake: 'Mistakes', look: 'Worth a look' };

export function showPanel(on) {
  if (on) showMap(false); // both sit on the right
  $('checkPanel').hidden = !on;
  $('checkBtn').classList.toggle('on', on);
  $('checkBtn').setAttribute('aria-expanded', on);
  if (on) {
    fillIcons($('checkPanel'));
    recheck();
  } else {
    ed.ring = null;
    render();
  }
}

/** Check the whole map again and show the result (the count on the button, and the list when the panel is open). */
export function recheck() {
  const map = wholeMap();
  const ignored = new Set(map.meta.checkIgnored);
  const all = checkMap(map, CHECK_FACTS);
  const issues = all.filter((issue) => !ignored.has(issue.id));
  showCount(issues);
  if (ed.ring) {
    ed.ring = issues.find((issue) => issue.id === ed.ring.id) || null; // follows a thing that moved; goes when it is put right
    render();
  }
  if (!$('checkPanel').hidden) list(issues, all.length - issues.length);
}

function make(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function list(issues, hidden) {
  const box = $('checkList');
  const scrolled = box.scrollTop;
  box.replaceChildren();
  if (!issues.length) box.append(make('p', 'hint', hidden ? 'Nothing else to look at.' : 'Nothing to look at. The map is fine.'));
  for (const weight of Object.keys(HEADS)) {
    const some = issues.filter((issue) => issue.weight === weight);
    if (some.length) box.append(make('h3', weight, `${HEADS[weight]} (${some.length})`), ...some.map(row));
  }
  if (hidden) {
    const foot = make('div', 'ckFoot', `${hidden} ignored`);
    const back = make('button', 'link', 'Bring back');
    back.title = 'Show the ignored ones again';
    back.onclick = () => ignore(null);
    foot.append(back);
    box.append(foot);
  }
  box.scrollTop = scrolled;
}

function row(issue) {
  const line = make('div', 'ckRow' + (ed.ring && ed.ring.id === issue.id ? ' on' : ''));
  line.dataset.kind = issue.kind;
  const go = make('button', 'ckGo');
  if (issue.lv !== null) {
    const level = make('b', '', lvNum(issue.lv));
    level.title = lvLabel(issue.lv);
    go.append(level);
    go.title = 'Show it on the map';
    go.onclick = () => goTo(issue);
  } else go.disabled = true; // about the whole map: nowhere to go
  go.append(make('span', '', issue.text));
  const skip = make('button', 'link', 'Ignore');
  skip.title = 'Don’t list this one again (saved in the map)';
  skip.onclick = () => ignore(issue.id);
  line.append(go, skip);
  return line;
}

function goTo(issue) {
  if (!lvHas(issue.lv)) return;
  edGo(issue.lv);
  ed.ring = issue;
  // the middle of the part of the map the panel leaves free
  const free = $('checkPanel').getBoundingClientRect().left - view.getBoundingClientRect().left;
  ed.panX = (free > 200 ? free : view.clientWidth) / 2 - issue.x * ed.zoom;
  ed.panY = view.clientHeight / 2 - issue.y * ed.zoom;
  recheck();
}

/** Hide one from now on, or with null bring all of them back. Undo takes it back like any other change. */
function ignore(id) {
  const { meta } = wholeMap();
  if (id === null) delete meta.checkIgnored;
  else meta.checkIgnored = [...(meta.checkIgnored || []), id];
  commit();
  recheck();
}
