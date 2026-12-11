// The flat 2D dice (locked design, tm1/mockups/dice-tray-mockup.html): d4 triangle, d6 square, d8 diamond, d10 and
// d100 kites, d12 pentagon, d20 hexagon with an inner triangle; the number in Cinzel.
// TM0.8.2: a dark number on light colours (white on dark ones), with an outline so it reads on any pattern; and dice
// patterns a player can pick besides their colour (src/rules/players.js DICE_PATTERNS).
import { inkOn } from '../../rules/players.js';

function shape(n) {
  switch (n) {
    case 4: return '<polygon points="50,8 93,86 7,86"/>';
    case 6: return '<rect x="14" y="14" width="72" height="72" rx="10"/>';
    case 8: return '<polygon points="50,4 92,50 50,96 8,50"/>';
    case 10: case 100: return '<polygon points="50,4 94,42 50,96 6,42"/>';
    case 12: return '<polygon points="50,5 93,36 77,89 23,89 7,36"/>';
    default: return '<polygon points="50,3 92,27 92,73 50,97 8,73 8,27"/>';
  }
}
const D20_INNER = '<polygon points="50,22 76,66 24,66" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="2"/>';
const numY = (n) => (n === 4 ? 70 : n === 12 ? 62 : n === 20 ? 56 : 58);
const SAFE = /^#[0-9a-f]{6}$/i;
let uid = 0;

/** What each pattern lays over the die's colour (in the die's 0–100 box, clipped to its shape). */
function overlay(pat, id) {
  // TM1.0.1: the player's own picture (a small data URL) fills the die
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(pat)) return `<image href="${pat}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>`;
  switch (pat) {
    case 'gem':
      return `<defs><radialGradient id="g${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient></defs><rect width="100" height="100" fill="url(#g${id})"/>`;
    case 'stripes':
      return `<defs><pattern id="p${id}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="16" fill="rgba(0,0,0,.26)"/></pattern></defs><rect width="100" height="100" fill="url(#p${id})"/>`;
    case 'dots':
      return `<defs><pattern id="p${id}" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="3.2" fill="rgba(255,255,255,.42)"/></pattern></defs><rect width="100" height="100" fill="url(#p${id})"/>`;
    case 'marble':
      return '<path d="M-5 30 C20 18 35 45 60 30 S95 20 110 35" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="3"/>' +
        '<path d="M-5 62 C18 50 40 78 62 60 S90 52 110 68" fill="none" stroke="rgba(255,255,255,.38)" stroke-width="2"/>' +
        '<path d="M10 100 C25 80 30 70 52 76 S80 92 98 80" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2.5"/>' +
        '<path d="M20 0 C28 20 22 30 40 40" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="2"/>';
    case 'stars': {
      const star = (x, y, r) => {
        const p = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 ? r * 0.45 : r;
          p.push((x + Math.cos(a) * rr).toFixed(1) + ',' + (y + Math.sin(a) * rr).toFixed(1));
        }
        return `<polygon points="${p.join(' ')}" fill="rgba(255,255,255,.55)"/>`;
      };
      return `<rect width="100" height="100" fill="rgba(10,10,40,.16)"/>${[[22, 24, 6], [76, 20, 4], [84, 58, 6], [18, 70, 4.5], [60, 86, 5], [40, 12, 3], [8, 44, 3]].map(([x, y, r]) => star(x, y, r)).join('')}`;
    }
    case 'checks':
      return `<defs><pattern id="p${id}" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="rgba(0,0,0,.22)"/><rect x="10" y="10" width="10" height="10" fill="rgba(0,0,0,.22)"/></pattern></defs><rect width="100" height="100" fill="url(#p${id})"/>`;
    case 'flames':
      return `<defs><linearGradient id="g${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff3d00" stop-opacity=".75"/><stop offset=".55" stop-color="#ffb300" stop-opacity=".35"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></linearGradient></defs>` +
        `<path d="M0 100 L0 70 C8 60 6 48 14 40 C16 54 24 56 26 46 C30 34 36 30 34 18 C46 30 44 46 50 52 C56 40 60 34 58 22 C70 34 70 50 74 54 C78 46 84 44 86 34 C94 46 92 60 100 66 L100 100 Z" fill="url(#g${id})"/>`;
    default:
      return '';
  }
}

/** One die as SVG: `n` sides, showing `val` (or nothing), `size` px, in colour `col`, with pattern `pat`. */
export function dieSVG(n, val, size, col, pat = 'plain') {
  const c = SAFE.test(col) ? col : '#c99a4b';
  const v = val == null ? '' : val === '?' ? '?' : String(val).replace(/[^0-9-]/g, ''); // TM1.19.0: ? for a secret death save
  const fs = v.length > 2 ? 26 : v.length > 1 ? 34 : 38;
  const id = 'pd' + uid++;
  const over = overlay(pat, id);
  const ink = inkOn(c);
  const pic = /^data:/.test(pat);
  // a number on a picture gets a heavier outline so it reads on anything
  const halo = ink === '#ffffff' || pic ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.7)';
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">` +
    (over ? `<defs><clipPath id="c${id}">${shape(n)}</clipPath></defs>` : '') +
    `<g fill="${c}">${shape(n)}</g>` +
    (over ? `<g clip-path="url(#c${id})">${over}</g>` : '') +
    `<g fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3" stroke-linejoin="round">${shape(n)}</g>${n === 20 ? D20_INNER : ''}` +
    `<text class="num" x="50" y="${numY(n)}" text-anchor="middle" dominant-baseline="middle" font-family="Cinzel,Georgia,serif" font-weight="700"  font-size="${fs}" fill="${pic ? '#ffffff' : ink}" stroke="${halo}" stroke-width="${pic ? 8 : 5}" stroke-linejoin="round" paint-order="stroke">${v}</text></svg>`;
}
