// @ts-check
// Rule tooltips: hovering a rules word ("Prone", "Restrained", "Difficult terrain", "Opportunity attack") shows
// the rule. markRules() marks the words in text made for the page; one listener shows the tip for any marked word.
// The conditions come with this file; the other rules come from the library data, fetched on the first hover of one.
import { CONDITIONS } from '../../rules/srd/conditions.js';
import { loadLibrary } from '../../rules/srd/load.js';

// rules words -> [rules section, part] in the SRD library
const TERMS = {
  'difficult terrain': ['Movement and Position', 'Difficult Terrain'],
  'opportunity attack': ['Making an Attack', 'Opportunity Attacks'],
  'opportunity attacks': ['Making an Attack', 'Opportunity Attacks'],
  advantage: ['Advantage and Disadvantage', ''],
  disadvantage: ['Advantage and Disadvantage', ''],
  'half cover': ['Cover', ''],
  'three-quarters cover': ['Cover', ''],
  'total cover': ['Cover', ''],
  concentration: ['Casting a Spell', 'Concentration'],
  'death saving throw': ['Damage and Healing', 'Death Saving Throws'],
  'death saving throws': ['Damage and Healing', 'Death Saving Throws'],
  'two-weapon fighting': ['Making an Attack', 'Two-Weapon Fighting'],
  grapple: ['Making an Attack', 'Grappling'],
  shove: ['Making an Attack', 'Shoving a Creature'],
  darkvision: ['The Environment', 'Darkvision'],
  blindsight: ['The Environment', 'Blindsight'],
  truesight: ['The Environment', 'Truesight'],
  'short rest': ['Resting', 'Short Rest'],
  'long rest': ['Resting', 'Long Rest'],
  'critical hit': ['Damage and Healing', 'Critical Hits'],
  dash: ['Actions in Combat', 'Dash'],
  disengage: ['Actions in Combat', 'Disengage'],
  dodge: ['Actions in Combat', 'Dodge'],
};
const CONDITION_WORDS = Object.keys(CONDITIONS).concat(['exhausted', 'exhaustion']);
const WORDS = [...CONDITION_WORDS, ...Object.keys(TERMS)].sort((a, b) => b.length - a.length);
const PATTERN = new RegExp(`\\b(${WORDS.map((w) => w.replace(/[-]/g, '\\-')).join('|')})\\b`, 'gi');
const keyOf = (w) => {
  const k = w.toLowerCase();
  if (k === 'exhausted') return 'exhaustion';
  return k;
};

/** Mark the rules words in some already-escaped HTML text (outside tags). */
export function markRules(html) {
  return String(html).replace(/(<[^>]*>)|([^<]+)/g, (all, tag, text) =>
    tag || text.replace(PATTERN, (w) => `<span class="dnRule" data-rule="${keyOf(w)}">${w}</span>`));
}

/** The text of a rule: [title, text] (a promise for library rules). */
export async function ruleText(key) {
  if (CONDITIONS[key]) return CONDITIONS[key];
  const t = TERMS[key];
  if (!t) return null;
  const lib = await loadLibrary();
  const sec = lib.rules.find((r) => r.n === t[0]);
  if (!sec) return null;
  const part = t[1] ? sec.parts.find((p) => p.n === t[1]) : null;
  const md = (part ? part.md : sec.md).replace(/^#+\s.*\n?/, '');
  return [part ? part.n : sec.n, md.replace(/\*\*|__|\*/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1200)];
}

let tip = null;
let showing = null;
/** Watch the page for hovers on rules words (once per page). */
export function attachTips() {
  if (tip) return;
  tip = document.createElement('div');
  tip.id = 'dnTip';
  tip.hidden = true;
  document.body.append(tip);
  document.addEventListener('pointerover', async (e) => {
    const el = e.target && e.target.closest ? e.target.closest('.dnRule') : null;
    if (!el) {
      if (showing) {
        tip.hidden = true;
        showing = null;
      }
      return;
    }
    if (showing === el) return;
    showing = el;
    const r = await ruleText(el.dataset.rule);
    if (showing !== el || !r) return;
    tip.textContent = '';
    const b = document.createElement('b');
    b.textContent = r[0];
    tip.append(b, document.createTextNode(r[1]));
    tip.hidden = false;
    const k = parseFloat(getComputedStyle(tip).zoom) || 1;
    const box = el.getBoundingClientRect();
    const w = tip.getBoundingClientRect().width;
    const h = tip.getBoundingClientRect().height;
    let x = Math.min(innerWidth - w - 8, Math.max(8, box.left));
    let y = box.bottom + 6;
    if (y + h > innerHeight - 8) y = Math.max(8, box.top - h - 6);
    tip.style.left = x / k + 'px';
    tip.style.top = y / k + 'px';
  });
}
