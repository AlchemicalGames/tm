// TM1.24.0 (D): a monster's stat block in the home page's look, for the Bestiary and the Rules page's reader: the type
// line above the name, four stat boxes (AC, HP, speed, challenge), the six abilities as tiles, then the other lines,
// and traits and actions under gold headings. The DM table keeps its own stat block (ui/stat-block.js). Keeps the
// class "sbk" on the block (the tests read its text).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SIZE = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
const AB = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
const mod = (s) => {
  const m = Math.floor((s - 10) / 2);
  return (m >= 0 ? '+' : '−') + Math.abs(m);
};
/** "15 (leather armor, shield)" → ["15", "leather armor, shield"]. */
const split = (v) => {
  const m = /^\s*([^(]+?)\s*(?:\((.*)\))?\s*$/.exec(String(v ?? ''));
  return m ? [m[1], m[2] || ''] : [String(v ?? ''), ''];
};

export const LOOK_STAT_CSS = `
.lkSb{color:#d6dade;font-size:calc(14.5*var(--u));line-height:1.5}
.lkSb .sbTop{display:flex;align-items:center;gap:calc(16*var(--u));margin-bottom:calc(18*var(--u))}
.lkSb .sbTok{display:grid;place-items:center;flex:none;width:calc(64*var(--u));height:calc(64*var(--u));border-radius:50%;background:radial-gradient(circle at 35% 30%,#59606b,#2a2f37);border:2px solid #b5513e}
.lkSb .sbTok svg{width:calc(42*var(--u));height:calc(42*var(--u))}
.lkSb .sbType{display:block;font-size:calc(12*var(--u));letter-spacing:.14em;text-transform:uppercase;color:var(--gold2)}
.lkSb h2{margin:calc(2*var(--u)) 0 0;font-size:calc(36*var(--u));line-height:1.1;color:var(--ink);letter-spacing:-.01em}
.lkSb h2 .bk{margin-left:calc(10*var(--u));font-size:calc(12*var(--u));font-weight:600;color:var(--dim);border:1px solid #3a404d;border-radius:5px;padding:calc(2*var(--u)) calc(6*var(--u));vertical-align:middle}
.lkSb .sbStats{display:grid;grid-template-columns:repeat(4,1fr);gap:calc(10*var(--u));margin-bottom:calc(16*var(--u))}
.lkSb .sbStat{padding:calc(11*var(--u)) calc(13*var(--u));border-radius:calc(12*var(--u));background:rgba(255,255,255,.04);border:1px solid var(--hline)}
.lkSb .sbStat small{display:block;font-size:calc(11*var(--u));letter-spacing:.12em;text-transform:uppercase;color:var(--dim2)}
.lkSb .sbStat b{font-size:calc(21*var(--u));color:var(--ink)}.lkSb .sbStat i{font-style:normal;font-size:calc(12.5*var(--u));color:var(--dim);margin-left:calc(5*var(--u))}
.lkSb .sbBody{background:linear-gradient(180deg,rgba(40,30,18,.5),rgba(14,17,21,.15));border:1px solid var(--gline);border-radius:calc(14*var(--u));padding:calc(18*var(--u)) calc(22*var(--u))}
.lkSb .sbAbs{display:grid;grid-template-columns:repeat(6,1fr);gap:calc(8*var(--u));margin-bottom:calc(14*var(--u))}
.lkSb .sbAbs div{text-align:center;padding:calc(7*var(--u)) 0;border-radius:calc(10*var(--u));background:rgba(255,255,255,.04);border:1px solid var(--hline)}
.lkSb .sbAbs small{display:block;font-size:calc(11*var(--u));letter-spacing:.12em;color:var(--dim2)}
.lkSb .sbAbs b{font-size:calc(20*var(--u));color:var(--ink)}.lkSb .sbAbs i{display:block;font-style:normal;color:var(--gold2);font-size:calc(13*var(--u))}
.lkSb p{margin:0 0 calc(6*var(--u))}.lkSb p b{color:var(--ink);font-weight:600}
.lkSb h3{margin:calc(16*var(--u)) 0 calc(8*var(--u));font-size:calc(13*var(--u));letter-spacing:.14em;text-transform:uppercase;color:var(--gold2);border-bottom:1px solid var(--gline);padding-bottom:calc(6*var(--u))}
.lkSb .ent b{font-style:italic}
@media (max-width:700px){.lkSb .sbStats{grid-template-columns:repeat(2,1fr)}.lkSb .sbAbs{grid-template-columns:repeat(3,1fr)}}`;

/** The stat block's HTML in the page look. icon: the monster's silhouette as SVG (or ''). */
export function statBlockLook(m, icon = '') {
  if (!m) return '';
  const line = (k, v) => (v !== undefined && v !== null && v !== '' ? `<p><b>${k}</b> ${esc(v)}</p>` : '');
  const ents = (L) => (Array.isArray(L) ? L.map(([n, t]) => `<p class="ent"><b>${esc(n)}.</b> ${esc(t).replace(/\n+/g, '<br>')}</p>`).join('') : '');
  const box = (k, [v, sub]) => `<div class="sbStat"><small>${k}</small><b>${esc(v)}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</div>`;
  const [ac, acWhy] = split(m.ac);
  const hp = m.inf ? ['∞', 'never falls'] : [String(m.hp ?? ''), m.hd || ''];
  const xp = m.xp !== undefined ? `${Number(m.xp).toLocaleString('en')} XP` : '';
  const sp = String(m.sp || '').split(',');
  const type = `${SIZE[m.z] || m.z || ''} ${m.t || ''}${m.a ? ' · ' + m.a : ''}${m.bk ? ' · ' + m.bk : ''}`;
  return `<article class="sbk lkSb"><div class="sbTop">${icon ? `<span class="sbTok">${icon}</span>` : ''}<div><span class="sbType">${esc(type)}</span><h2>${esc(m.n)}</h2></div></div>
<div class="sbStats">${box('Armor Class', [ac, acWhy])}${box('Hit Points', hp)}${box('Speed', [sp[0] || '', sp.slice(1).join(',').trim()])}${box('Challenge', [String(m.cr ?? ''), xp])}</div>
<div class="sbBody"><div class="sbAbs">${(m.ab || []).map((s, i) => `<div><small>${AB[i]}</small><b>${s}</b><i>${mod(s)}</i></div>`).join('')}</div>
${line('Saving Throws', m.sv)}${line('Skills', m.sk)}${line('Damage Vulnerabilities', m.vu)}${line('Damage Resistances', m.re)}${line('Damage Immunities', m.im)}${line('Condition Immunities', m.ci)}${line('Senses', m.se)}${line('Languages', m.la || '—')}${m.pb ? line('Proficiency Bonus', '+' + m.pb) : ''}
${m.tr && m.tr.length ? `<h3>Traits</h3>${ents(m.tr)}` : ''}${m.ac2 && m.ac2.length ? `<h3>Actions</h3>${ents(m.ac2)}` : ''}${m.rx && m.rx.length ? `<h3>Reactions</h3>${ents(m.rx)}` : ''}${m.lg && m.lg.length ? `<h3>Legendary Actions</h3>${ents(m.lg)}` : ''}</div></article>`;
}
