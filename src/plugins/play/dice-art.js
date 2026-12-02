// The flat 2D dice (locked design, tm1/mockups/dice-tray-mockup.html): d4 triangle, d6 square, d8 diamond, d10 and
// d100 kites, d12 pentagon, d20 hexagon with an inner triangle; the number in Cinzel, white.
function shape(n) {
  switch (n) {
    case 4: return '<polygon points="50,8 93,86 7,86"/>';
    case 6: return '<rect x="14" y="14" width="72" height="72" rx="10"/>';
    case 8: return '<polygon points="50,4 92,50 50,96 8,50"/>';
    case 10: case 100: return '<polygon points="50,4 94,42 50,96 6,42"/>';
    case 12: return '<polygon points="50,5 93,36 77,89 23,89 7,36"/>';
    default: return '<polygon points="50,3 92,27 92,73 50,97 8,73 8,27"/><polygon points="50,22 76,66 24,66" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="2"/>';
  }
}
const numY = (n) => (n === 4 ? 70 : n === 12 ? 62 : n === 20 ? 56 : 58);
const SAFE = /^#[0-9a-f]{6}$/i;
/** One die as SVG: `n` sides, showing `val` (or nothing), `size` px, in colour `col`. */
export function dieSVG(n, val, size, col) {
  const c = SAFE.test(col) ? col : '#c99a4b';
  const v = val == null ? '' : String(val);
  const fs = v.length > 2 ? 24 : v.length > 1 ? 30 : 34;
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><g fill="${c}" stroke="rgba(0,0,0,.45)" stroke-width="3" stroke-linejoin="round">${shape(n)}</g>` +
    `<text class="num" x="50" y="${numY(n)}" text-anchor="middle" dominant-baseline="middle" font-family="Cinzel,Georgia,serif" font-weight="700" font-size="${fs}" fill="#fff" stroke="rgba(0,0,0,.35)" stroke-width="1">${v.replace(/[^0-9-]/g, '')}</text></svg>`;
}
