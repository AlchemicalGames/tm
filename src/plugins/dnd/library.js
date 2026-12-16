// The rules library (TM0.9, DM table): search the SRD 5.1 rules, conditions, spells, monsters and items in one box.
// Its data is fetched the first time the panel opens (spells and the rest are two downloads; monsters are the table's own).
import { TABLE } from '../table-api.js';
import { CONDITIONS } from '../../rules/srd/conditions.js';
import { loadLibrary, loadSpells } from '../../rules/srd/load.js';
import { markRules } from './tips.js';
import { iconSvg } from '../../ui/icons.js';
import { TURN_GUIDE, TABLE_NOTES } from '../../rules/srd/turn-guide.js';
import { esc } from '../../ui/html.js';

const CATS = [['all', 'All'], ['rules', 'Rules'], ['cond', 'Conditions'], ['spell', 'Spells'], ['mon', 'Monsters'], ['item', 'Items']];
// TM1.21.0 (I): an icon on each chip and on each row, by kind
const CAT_ICON = { all: 'search', rules: 'book', cond: 'heart', spell: 'wand', mon: 'skull', item: 'bag' };
// TM1.21.0 (B): the home page's Rules page has no table: its monsters, their stat blocks and the DM's book rows come with it
let SRC = null;
const ORD = ['cantrip', '1st-level', '2nd-level', '3rd-level', '4th-level', '5th-level', '6th-level', '7th-level', '8th-level', '9th-level'];
let index = null;

/** Everything searchable: [{ cat, n, sub, open() -> html }]. */
// TM1.18.0 (E): a player's library has no monsters (their list isn't even loaded there)
async function buildIndex(noMon) {
  const [lib, spells] = await Promise.all([loadLibrary(), loadSpells(), noMon || SRC ? null : TABLE.srdLoad()]);
  const out = [{ cat: 'rules', ...TURN_GUIDE }]; // TM1.24.0 (B): for players new to D&D
  for (const r of lib.rules) {
    out.push({ cat: 'rules', n: r.n, sub: 'Rules', md: r.md });
    for (const p of r.parts) out.push({ cat: 'rules', n: p.n, sub: r.n, md: p.md });
  }
  for (const k in CONDITIONS) out.push({ cat: 'cond', n: CONDITIONS[k][0], sub: 'Condition', md: CONDITIONS[k][1] });
  for (const s of spells)
    out.push({ cat: 'spell', n: s.n, sub: s.lvl ? `${ORD[s.lvl]} ${s.school.toLowerCase()}` : `${s.school} cantrip`, spell: s });
  const SRD = SRC ? { m: SRC.mons || {} } : TABLE.vs.SRD;
  if (SRD && !noMon) for (const k in SRD.m) out.push({ cat: 'mon', n: SRD.m[k].n, sub: `CR ${SRD.m[k].cr} ${SRD.m[k].t}`, mon: k });
  for (const i of lib.items) out.push({ cat: 'item', n: i.n, sub: i.cat, md: i.text });
  for (const m of lib.magic) out.push({ cat: 'item', n: m.n, sub: `Magic item${m.rarity ? ', ' + m.rarity.toLowerCase() : ''}`, md: m.text });
  for (const e of (SRC && SRC.extra) || []) out.push(e);
  for (const e of out) e.key = e.n.toLowerCase();
  return out;
}

/** A small, safe markdown: headings, bold/italic, lists, tables and paragraphs. */
export function mdHtml(md) {
  const lines = String(md || '').split('\n');
  let h = '';
  let table = null;
  const inline = (t) => markRules(esc(t)).replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  const flush = () => {
    if (table) h += '<table>' + table.map((r, i) => '<tr>' + r.map((c) => (i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join('') + '</tr>').join('') + '</table>';
    table = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\|/.test(line)) {
      if (/^\|[\s|:-]+\|$/.test(line)) continue;
      (table ||= []).push(line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      continue;
    }
    flush();
    const m = /^(#{1,6})\s+(.*)$/.exec(line);
    if (m) h += `<h${Math.min(6, m[1].length + 2)}>${inline(m[2])}</h${Math.min(6, m[1].length + 2)}>`;
    else if (/^\s*[-*•]\s+/.test(line)) h += `<p>• ${inline(line.replace(/^\s*[-*•]\s+/, ''))}</p>`;
    else if (line.trim()) h += `<p>${inline(line)}</p>`;
  }
  flush();
  return h;
}

/** player: a remote player's Game rules (TM1.18.0 E: Monsters greyed out, no monsters in any search).
 * TM1.24.0 (B), the Rules page: reader (an element): entries open there, beside the list, instead of replacing it;
 * grouped: results under a heading per kind; events: the element clicks are heard on (default box), for a page that
 * moves the search, chips and results elsewhere. */
export function libraryView(box, { player = false, src = null, reader = null, grouped = false, events = box } = {}) {
  if (src && src !== SRC) (SRC = src), (index = null);
  const ui = { q: '', cat: 'all', doc: null };
  // TM1.25.2 (C): a player's chips are Rules · Conditions · Spells · Items on one row: none lit shows everything, and the
  // lit one again goes back to everything (no All, no Monsters)
  const off = (k) => player && (k === 'mon' || k === 'all');
  box.innerHTML = `<input class="dnSearch" type="search" placeholder="Search rules, spells, ${player ? '' : 'monsters, '}items…" aria-label="Search the rules">
<div class="dnCats${player ? ' pl' : ''}">${CATS.filter(([k]) => !off(k)).map(([k, n]) => `<button class="sm${k === 'all' && !player ? ' on' : ''}" data-cat="${k}">${iconSvg(CAT_ICON[k], 14)}${n}</button>`).join('')}</div><div class="dnRes" role="list"><p class="hint">Loading the SRD…</p></div>`;
  const input = box.querySelector('.dnSearch');
  const res = box.querySelector('.dnRes');
  const draw = () => {
    if (!index) return;
    if (reader) {
      if (ui.doc) {
        reader.innerHTML = `<div class="dnDoc">${docHtml(ui.doc)}</div>`;
        reader.scrollTop = 0;
      }
    } else if (ui.doc) {
      res.innerHTML = `<button class="sm dnBack">← Back to results</button><div class="dnDoc">${docHtml(ui.doc)}</div>`;
      res.scrollTop = 0;
      return;
    }
    const q = ui.q.trim().toLowerCase();
    let hits = index.filter((e) => ui.cat === 'all' || e.cat === ui.cat);
    if (q) {
      const score = (e) => (e.key === q ? 0 : e.key.startsWith(q) ? 1 : e.key.includes(q) ? 2 : (e.md || '').toLowerCase().includes(q) ? 3 : 9);
      hits = hits.map((e) => [score(e), e]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n)).map(([, e]) => e);
    } else hits = hits.slice().sort((a, b) => a.n.localeCompare(b.n));
    const shown = hits.slice(0, 80);
    if (grouped && ui.cat === 'all') shown.sort((a, b) => CATS.findIndex(([k]) => k === a.cat) - CATS.findIndex(([k]) => k === b.cat));
    let last = '';
    const head = (e) => (grouped && ui.cat === 'all' && e.cat !== last ? `<p class="dnGrp">${CATS.find(([k]) => k === (last = e.cat))[1]}</p>` : '');
    res.innerHTML = hits.length
      ? shown.map((e) => `${head(e)}<button class="dnHit${e === ui.doc ? ' on' : ''}" data-i="${index.indexOf(e)}">${iconSvg(CAT_ICON[e.cat] || 'book', 15)}<span>${esc(e.n)}</span><small>${esc(e.sub)}</small></button>`).join('') + (hits.length > 80 ? `<p class="hint">${hits.length - 80} more: type more of the name.</p>` : '')
      : '<p class="hint">Nothing found in the SRD 5.1.</p>';
  };
  input.addEventListener('input', () => {
    ui.q = input.value;
    ui.doc = null;
    draw();
  });
  if (events.lvOff) events.lvOff.abort(); // a view made again in the same place hears clicks once
  events.lvOff = new AbortController();
  const cats = box.querySelector('.dnCats');
  events.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cat]');
    if (c && c.disabled) return;
    if (c) {
      ui.cat = player && ui.cat === c.dataset.cat ? 'all' : c.dataset.cat;
      ui.doc = null;
      for (const b of cats.querySelectorAll('[data-cat]')) b.classList.toggle('on', b.dataset.cat === ui.cat);
      draw();
      return;
    }
    const h = e.target.closest('.dnHit');
    if (h) {
      ui.doc = index[+h.dataset.i];
      if (reader) for (const b of res.querySelectorAll('.dnHit')) b.classList.toggle('on', b === h);
      draw();
      return;
    }
    if (e.target.closest('.dnBack')) {
      ui.doc = null;
      draw();
    }
  }, { signal: events.lvOff.signal });
  let want = null; // open() before the index is ready
  const openNow = () => {
    const e = want && index.find((x) => x.key === want);
    want = null;
    if (e) (ui.doc = e), draw();
    return !!e;
  };
  if (!index) buildIndex(player).then((i) => {
    index = i;
    draw();
    openNow();
  }).catch((err) => {
    console.error(err);
    res.innerHTML = '<p class="hint">The rules couldn’t be loaded. Check the connection and open the panel again.</p>';
  });
  else draw();
  setTimeout(() => input.focus(), 30);
  return {
    /** TM1.24.0 (B): show the entry with this name (case ignored); false if there is none. */
    open(name) {
      want = String(name).toLowerCase();
      return index ? openNow() : true;
    },
    /** TM1.24.0 (B): pick a kind chip, as a click does. */
    cat(k) {
      const c = cats.querySelector(`[data-cat="${k}"]`);
      if (c) c.click();
    },
    search(q, cat = 'all') {
      ui.q = q;
      ui.cat = cat;
      input.value = q;
      ui.doc = null;
      draw();
    },
  };
}

function docHtml(e) {
  if (e.spell) {
    const s = e.spell;
    return `<h3>${esc(s.n)}</h3><div class="meta">${esc(e.sub)}${s.ritual ? ' (ritual)' : ''}</div>
<p><b>Casting time:</b> ${esc(s.time)}<br><b>Range:</b> ${esc(s.range)}<br><b>Components:</b> ${esc(s.comp)}<br><b>Duration:</b> ${s.conc ? 'Concentration, ' : ''}${esc(s.dur)}</p>
${mdHtml(s.text)}${s.higher ? `<p><b><i>At higher levels.</i></b> ${markRules(esc(s.higher))}</p>` : ''}<p class="meta">Classes: ${esc(s.cls.join(', '))}</p>`;
  }
  if (e.mon) {
    if (SRC) return `<div class="dnMon">${SRC.monHtml(SRC.mons[e.mon])}</div>`;
    const m = TABLE.vs.SRD.m[e.mon];
    return `<div class="dnMon">${TABLE.monCardHtml(m, { nm: m.n, cond: [] }, false)}</div>`;
  }
  if (e.row) return rowHtml(e);
  const own = TABLE_NOTES[e.key]; // TM1.24.0 (B): the table's own rules
  const note = own ? `<div class="dnOwn">${mdHtml(own)}</div>` : '';
  return `<h3>${esc(e.n)}</h3><div class="meta">${esc(e.sub)}</div>${mdHtml(e.md.replace(/^#{1,6}\s.*\n?/, ''))}${note}<p class="meta">${e.n === TURN_GUIDE.n ? 'Written for this app' : 'SRD 5.1 · CC BY 4.0'}</p>`;
}

// TM1.21.0 (B): one of the DM's book rows (the Rules page, when the library is connected): what the slot file says
function rowHtml(e) {
  const r = e.row;
  const line = (k, v) => (v ? `<b>${k}:</b> ${esc(v)}<br>` : '');
  return `<h3>${esc(e.n)}</h3><div class="meta">${esc(e.sub)}</div><p>${line('Casting time', r.time)}${line('Range', r.range)}${line('Target', r.target)}${line('Area', r.area)}${line('Duration', (r.conc ? 'Concentration, ' : '') + (r.dur || ''))}${line('From', r.from)}</p>${r.does ? `<p>${markRules(esc(r.does))}</p>` : ''}<p class="meta">From your books (your library)</p>`;
}
