// TM1.15.0: the monster list with filters (tm1.15.0-plan.md, B1 and B4), shared by the DM table's picker and the
// bestiary page (and a later bestiary editor). Rows show the silhouette, name, CR, size, type, AC and HP; filters: the
// search text, CR from–to, type, size and book; sort by name or CR. Pure DOM and data: the caller gives the monsters
// ({ key: stat block }), the silhouettes ({ icon key: SVG path on a 512 grid }) and what a click does.

export const CRS = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
export const crNum = (cr) => (String(cr).includes('/') ? 1 / +String(cr).split('/')[1] : +cr || 0);
const SIZE_W = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
/** "humanoid (goblinoid)" → "humanoid"; "swarm of Tiny beasts" → "swarm". */
export const typeOf = (t) => String(t || '').toLowerCase().replace(/\s*\(.*$/, '').split(' ')[0] || 'other';
const hpOf = (m) => (m.inf ? '∞' : String(m.hp ?? ''));

/** The rows of a monster map: [{ k, n, cr, c (number), z, t, ty, ac, hp, ic, bk }]. */
export function monRows(M) {
  return Object.entries(M || {}).map(([k, m]) => ({
    k, n: m.n, cr: String(m.cr), c: crNum(m.cr), z: m.z, t: m.t, ty: typeOf(m.t), ac: String(m.ac || '').split(' (')[0], hp: hpOf(m), ic: m.ic || '', bk: m.bk || 'SRD',
  }));
}

/** Filter and sort: f = { q, lo, hi (CR strings or ''), ty, z, bk, sort: 'name' | 'cr' }. Built-ins (the dummy) first. */
export function filterRows(rows, f = {}) {
  const q = String(f.q || '').trim().toLowerCase();
  const lo = f.lo ? crNum(f.lo) : -1;
  const hi = f.hi ? crNum(f.hi) : 99;
  const out = rows.filter((r) => (!q || r.n.toLowerCase().includes(q)) && r.c >= lo && r.c <= hi && (!f.ty || r.ty === f.ty) && (!f.z || r.z === f.z) && (!f.bk || r.bk === f.bk));
  const first = (r) => (r.k === 'dummy' ? 0 : 1);
  const starts = (r) => (q && r.n.toLowerCase().startsWith(q) ? 0 : 1);
  return out.sort((a, b) => first(a) - first(b) || starts(a) - starts(b) || (f.sort === 'cr' ? a.c - b.c : 0) || a.n.localeCompare(b.n));
}

const CSS = `.mlBox{display:flex;flex-direction:column;min-height:0;height:100%;font:12.5px/1.35 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6}
.mlF{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px;border-bottom:1px solid #2e333d}
.mlF input,.mlF select{font:inherit;background:#12141a;color:#e6e2d6;border:1px solid #3a404d;border-radius:6px;padding:4px 6px}
.mlF input[type=search]{flex:1;min-width:140px}.mlF label{display:flex;align-items:center;gap:4px;color:#9d998c}
.mlZ{display:flex;gap:2px}.mlZ button{font:600 11px/1 'IBM Plex Sans',system-ui,sans-serif;width:24px;height:24px;border-radius:5px;border:1px solid #3a404d;background:#1b1e25;color:#cfcabd;cursor:pointer}
.mlZ button.on{background:#f3dcab;color:#14161b;border-color:#f3dcab}
.mlN{padding:4px 12px;color:#9d998c;font-size:11.5px}
.mlL{flex:1;overflow:auto;min-height:0}
.mlR{display:grid;grid-template-columns:34px 1fr 52px 70px 44px 50px;align-items:center;gap:8px;width:100%;padding:4px 10px;border:0;border-bottom:1px solid #22262e;
background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.mlR:hover,.mlR:focus-visible,.mlR.on{background:#232833}
.mlR svg{width:28px;height:28px}.mlR b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mlR b small{color:#9d998c;font-weight:400;margin-left:6px}
.mlR span{color:#b9b4a6;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mlR .cr{color:#f3dcab}
.mlH{position:sticky;top:0;background:#181b22;cursor:default;color:#9d998c;font-size:11px;text-transform:uppercase;letter-spacing:.04em}.mlH:hover{background:#181b22}`;
let styled = false;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** A silhouette as SVG (the SRD's 512-unit paths). */
export const silhouette = (d) => (d ? `<svg viewBox="0 0 512 512" aria-hidden="true"><path d="${esc(d)}" fill="#cfcabd"/></svg>` : '<svg viewBox="0 0 512 512" aria-hidden="true"><circle cx="256" cy="256" r="150" fill="#3a404d"/></svg>');

/**
 * The list with its filters. o = { monsters: { key: m }, icons: { ic: path }, onPick(key), state: {…filters kept
 * between openings}, books: show the book filter }. Returns { el, refresh(monsters) }.
 */
export function monBrowser(o) {
  if (!styled) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    styled = true;
  }
  const f = (o.state ||= { q: '', lo: '', hi: '', ty: '', z: '', bk: '', sort: 'name' });
  let rows = monRows(o.monsters);
  const box = document.createElement('div');
  box.className = 'mlBox';
  const types = () => [...new Set(rows.map((r) => r.ty))].sort();
  const books = () => [...new Set(rows.map((r) => r.bk))].sort((a, b) => (a === 'SRD' ? -1 : b === 'SRD' ? 1 : a.localeCompare(b)));
  const opt = (v, l, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`;
  const crSel = (k, title) => `<select data-f="${k}" aria-label="${title}" title="${title}">${opt('', k === 'lo' ? 'any' : 'any', f[k])}${CRS.map((c) => opt(c, c, f[k])).join('')}</select>`;
  function filters() {
    return `<div class="mlF"><input type="search" data-f="q" placeholder="Search by name" aria-label="Search monsters" value="${esc(f.q)}">
<label>CR ${crSel('lo', 'Lowest CR')}–${crSel('hi', 'Highest CR')}</label>
<select data-f="ty" aria-label="Type" title="Creature type">${opt('', 'Any type', f.ty)}${types().map((t) => opt(t, t[0].toUpperCase() + t.slice(1), f.ty)).join('')}</select>
<span class="mlZ" role="radiogroup" aria-label="Size">${Object.keys(SIZE_W).map((z) => `<button type="button" data-z="${z}" title="${SIZE_W[z]}" aria-label="${SIZE_W[z]}" class="${f.z === z ? 'on' : ''}">${z}</button>`).join('')}</span>
${o.books !== false && books().length > 1 ? `<select data-f="bk" aria-label="Book" title="Book">${opt('', 'All books', f.bk)}${books().map((b) => opt(b, b, f.bk)).join('')}</select>` : ''}
<select data-f="sort" aria-label="Sort" title="Sort">${opt('name', 'By name', f.sort)}${opt('cr', 'By CR', f.sort)}</select></div><div class="mlN"></div><div class="mlL" role="listbox" aria-label="Monsters"></div>`;
  }
  function list() {
    const L = filterRows(rows, f);
    box.querySelector('.mlN').textContent = `${L.length} of ${rows.length} monsters`;
    box.querySelector('.mlL').innerHTML = `<div class="mlR mlH" aria-hidden="true"><span></span><span>Name</span><span>CR</span><span>Type</span><span>AC</span><span>HP</span></div>` +
      L.map((r) => `<button type="button" class="mlR" role="option" data-k="${esc(r.k)}" title="${esc(r.n)}: ${SIZE_W[r.z] || ''} ${esc(r.t)}"><i>${silhouette(o.icons && o.icons[r.ic])}</i><b>${esc(r.n)}${r.bk !== 'SRD' && r.k !== 'dummy' ? `<small>${esc(r.bk)}</small>` : ''}</b><span class="cr">${esc(r.cr)}</span><span>${esc(r.ty)}</span><span>${esc(r.ac)}</span><span>${esc(r.hp)}</span></button>`).join('');
  }
  function render() {
    box.innerHTML = filters();
    list();
  }
  box.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.f;
    if (!k) return;
    f[k] = e.target.value;
    list();
  });
  box.addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]');
    if (z) {
      f.z = f.z === z.dataset.z ? '' : z.dataset.z;
      for (const b of box.querySelectorAll('[data-z]')) b.classList.toggle('on', b.dataset.z === f.z);
      return list();
    }
    const r = e.target.closest('.mlR[data-k]');
    if (!r) return;
    for (const x of box.querySelectorAll('.mlR.on')) x.classList.remove('on');
    r.classList.add('on');
    if (o.onPick) o.onPick(r.dataset.k);
  });
  render();
  return {
    el: box,
    refresh(M) {
      rows = monRows(M);
      render();
    },
    focus: () => box.querySelector('input[type=search]').focus(),
  };
}
