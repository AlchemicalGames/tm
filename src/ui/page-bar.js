// TM1.24.0 (A): the top bar on the Rules, Armoury, Bestiary, The Lab and Custom abilities pages: Home, the app's name,
// and links to the pages the home page lists, the current one in gold. It replaces those pages' own Home button
// (home-btn.js stays for any other page). The Home button keeps id="homeBtn" (the tests click it).
import { iconSvg } from './icons.js';

// the home page's right-hand list, in its order (apps/start/main.js LIST)
export const PAGES = [
  { key: 'editor', page: 'editor', icon: 'edit', title: 'Map builder', tip: 'Build and edit maps' },
  { key: 'rules', page: 'rules', icon: 'book', title: 'Rules', tip: 'Conditions, spells, monsters and items' },
  { key: 'armoury', page: 'armoury', icon: 'shield', title: 'Armoury', tip: 'Weapons, armour, items and potions' },
  { key: 'bestiary', page: 'bestiary', icon: 'dragon', title: 'Bestiary', tip: 'Every monster, with its full stat block' },
  { key: 'lab', page: 'lab', icon: 'spark', title: 'The Lab', tip: 'Try every spell, attack and animation' },
  { key: 'custom', page: 'lab', q: '?custom=1', icon: 'star', title: 'Custom abilities', tip: 'Make your own abilities for your games' },
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** The bar as an element. active: this page's key; href(page): the address of a page (boot.js pageHref). */
export function pageBar(active, href) {
  const bar = document.createElement('header');
  bar.className = 'lkTop';
  bar.innerHTML = `<a class="homeBtn" id="homeBtn" href="${esc(href('index'))}" title="Home" aria-label="Home">${iconSvg('home', 18)}</a>`
    + '<span class="lkBrand">Tabletop <em>Map Editor</em></span>'
    + `<nav class="lkNav" aria-label="Pages">${PAGES.map((p) => `<a href="${esc(href(p.page) + (p.q || ''))}" data-nav="${p.key}" title="${esc(p.title + ': ' + p.tip)}"${p.key === active ? ' class="on" aria-current="page"' : ''}>${iconSvg(p.icon, 17)}<span>${esc(p.title)}</span></a>`).join('')}</nav>`;
  return bar;
}
