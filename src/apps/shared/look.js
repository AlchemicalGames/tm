// TM1.24.0 (A): what the five pages in the home page's look share: the look (ui/page-look.js) and the top bar
// (ui/page-bar.js), with the real page addresses. Map builder from the bar opens the editor with no map, like the home
// page's (FRESH_KEY).
import { pageLook } from '../../ui/page-look.js';
import { pageBar } from '../../ui/page-bar.js';
import { FRESH_KEY, pageHref } from '../boot.js';

/** Put the look and the top bar on this page; returns the bar (already the body's first child). */
export function lookPage(name, { app = false } = {}) {
  pageLook(name, { app });
  const bar = pageBar(name, pageHref);
  const ed = bar.querySelector('[data-nav="editor"]');
  ed.addEventListener('click', () => {
    try {
      sessionStorage.setItem(FRESH_KEY, 'editor');
    } catch {
      // the editor opens as before
    }
  });
  document.body.prepend(bar);
  return bar;
}

/** The page heading: big title with a gold word, the description, the source line, and buttons on the right. */
export function lookHead({ before = 'The', gold, text, src = '', acts = [] }) {
  const head = document.createElement('div');
  head.className = 'lkHead';
  const left = document.createElement('div');
  const h1 = document.createElement('h1');
  h1.append(before ? before + ' ' : '');
  const em = document.createElement('em');
  em.textContent = gold;
  h1.append(em);
  const p = document.createElement('p');
  p.textContent = text;
  const s = document.createElement('small');
  s.className = 'lkSrc';
  s.textContent = src;
  left.append(h1, p, s);
  const right = document.createElement('div');
  right.className = 'lkActs';
  right.append(...acts);
  head.append(left, right);
  return { head, src: s, acts: right };
}
