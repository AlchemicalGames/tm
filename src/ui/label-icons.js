// TM1.21.0 (I): icons beside the words on buttons that were words only (the icon audit in tm1.21.0-plan.md). One list
// of button words → icon, applied to every button with exactly those words as it appears (prompts, panels, menus that
// draw themselves later included), so each place doesn't need its own code. The words stay: these are decisions.
// Loaded after the page has started (boot.js), never in a first download.
import { iconSvg } from './icons.js';

export const LABEL_ICONS = {
  // Rules panel, Creatures, the sheet
  'Rules (SRD)': 'book', 'Place whole party': 'users', 'New party': 'new', 'Load party file…': 'upload', 'Edit sheet': 'edit',
  'New PDF…': 'upload', 'Save as file': 'download', Inspiration: 'star', 'Roll death save': 'heart', 'Upload a picture': 'image',
  'New character': 'userPlus', 'Import PDF or file…': 'upload', Sheet: 'book', Characters: 'users',
  // the DM's prompts (damage, death, saves)
  Apply: 'check', Half: 'half', Double: 'copy', Dismiss: 'x', 'Succeed instead': 'check', 'Roll for them': 'dice', 'Roll damage': 'dice', Done: 'check',
  // grapple and shove
  'Knock prone': 'down', 'Push 5 ft': 'right', 'Let go': 'unlink', Drag: 'link',
  // remote play and the TV
  'Open TV': 'tv', 'Bring players here': 'users', 'New link': 'link', 'Use this window as the TV': 'tv', 'Let in': 'check', 'Turn away': 'ban',
  // Settings tabs, the players' Tools
  Look: 'paint', World: 'tree', Sound: 'sound', Speed: 'gauge', Rules: 'book', Normal: 'dice', 'Adv.': 'front', 'Dis.': 'back',
  Smooth: 'gauge', Lighter: 'feet', 'Speed test': 'gauge',
  // the dice tray, combat, the monster token menu
  Clear: 'eraser', Roll: 'dice', Secret: 'lock', Group: 'users', 'End turn': 'skip', 'Start now': 'play', 'End combat': 'stop',
  'Stat card': 'book', 'Picture…': 'image', 'Remove picture': 'trash',
  // the editor, the Armoury, the Lab
  Place: 'pin', Scatter: 'scatter', Line: 'line', New: 'new', Import: 'upload', Export: 'download', Save: 'save', Delete: 'trash',
  'Try it': 'spark', Edit: 'edit', Reset: 'reset', Dummy: 'token', Copy: 'copy',
};

/** The icon for a button's words, or ''. */
export const iconFor = (words) => LABEL_ICONS[String(words || '').replace(/\s+/g, ' ').trim().replace(/ \(\d+\)$/, '')] || ''; // 'Characters (3)' too

function mark(b) {
  if (b.querySelector('svg,img') || b.classList.contains('noLi')) return;
  const n = iconFor(b.textContent);
  if (!n) return;
  b.insertAdjacentHTML('afterbegin', iconSvg(n, 14).replace('class="ic"', 'class="ic li"'));
  b.classList.add('hasLi');
}
function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.tagName === 'BUTTON') return mark(root);
  for (const b of root.querySelectorAll('button')) mark(b);
}

/** Start: every button now and from now on. */
export function labelIcons(root = document.body) {
  if (!root || root.dataset.li) return;
  root.dataset.li = '1';
  const st = document.createElement('style');
  st.textContent = 'button.hasLi{display:inline-flex;align-items:center;justify-content:center;gap:5px}button .ic.li{flex:none;opacity:.9}';
  document.head.append(st);
  scan(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') {
        for (const n of m.addedNodes) scan(n);
        if (m.target.tagName === 'BUTTON') mark(m.target);
      } else if (m.target.parentElement && m.target.parentElement.tagName === 'BUTTON') mark(m.target.parentElement);
    }
  }).observe(root, { subtree: true, childList: true, characterData: true });
}
