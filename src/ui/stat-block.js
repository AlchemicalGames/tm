// TM1.15.0: a monster's full stat block as HTML (the bestiary page, tm1.15.0-plan.md B2). Pure: give it a stat block in
// the app's monster shape (n, z, t, a, ac, hp, hd, sp, ab, sv, sk, re, im, vu, ci, se, la, cr, xp, pb, tr, ac2, rx, lg, bk).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SIZE = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
const AB = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
const mod = (s) => {
  const m = Math.floor((s - 10) / 2);
  return (m >= 0 ? '+' : '−') + Math.abs(m);
};

export const STAT_CSS = `.sbk{font:13px/1.45 'IBM Plex Sans',system-ui,sans-serif;color:#e6e2d6;max-width:640px}
.sbk h2{margin:0;font:600 22px/1.2 'IBM Plex Sans',system-ui,sans-serif;color:#f3dcab}.sbk .sub{color:#b9b4a6;font-style:italic;margin:2px 0 8px}
.sbk .bk{display:inline-block;margin-left:8px;font:600 11px/1 'IBM Plex Sans',system-ui,sans-serif;font-style:normal;color:#9d998c;border:1px solid #3a404d;border-radius:4px;padding:2px 5px;vertical-align:2px}
.sbk hr{border:0;border-top:2px solid #6b3a2a;margin:8px 0}.sbk p{margin:3px 0}.sbk b{color:#f3dcab;font-weight:600}
.sbk .abs{display:grid;grid-template-columns:repeat(6,1fr);text-align:center;gap:4px;margin:6px 0}.sbk .abs b{display:block;font-size:11.5px}
.sbk h3{margin:12px 0 4px;font:600 15px/1.2 'IBM Plex Sans',system-ui,sans-serif;color:#f3dcab;border-bottom:1px solid #6b3a2a;padding-bottom:2px}
.sbk .ent b{font-style:italic}`;

/** The stat block's HTML. */
export function statBlockHtml(m) {
  if (!m) return '';
  const line = (k, v) => (v !== undefined && v !== null && v !== '' ? `<p><b>${k}</b> ${esc(v)}</p>` : '');
  const ents = (L) => (Array.isArray(L) ? L.map(([n, t]) => `<p class="ent"><b>${esc(n)}.</b> ${esc(t).replace(/\n+/g, '<br>')}</p>`).join('') : '');
  const hp = m.inf ? '∞ (never falls)' : `${m.hp}${m.hd ? ` (${m.hd})` : ''}`;
  const cr = `${m.cr}${m.xp !== undefined ? ` (${Number(m.xp).toLocaleString('en')} XP)` : ''}`;
  return `<article class="sbk"><h2>${esc(m.n)}${m.bk && m.bk !== 'SRD' ? `<span class="bk">${esc(m.bk)}</span>` : ''}</h2>
<p class="sub">${esc(SIZE[m.z] || m.z)} ${esc(m.t)}${m.a ? `, ${esc(m.a)}` : ''}</p><hr>
${line('Armor Class', m.ac)}${line('Hit Points', hp)}${line('Speed', m.sp)}<hr>
<div class="abs">${(m.ab || []).map((s, i) => `<div><b>${AB[i]}</b>${s} (${mod(s)})</div>`).join('')}</div><hr>
${line('Saving Throws', m.sv)}${line('Skills', m.sk)}${line('Damage Vulnerabilities', m.vu)}${line('Damage Resistances', m.re)}${line('Damage Immunities', m.im)}${line('Condition Immunities', m.ci)}${line('Senses', m.se)}${line('Languages', m.la || '—')}${line('Challenge', cr)}${m.pb ? line('Proficiency Bonus', '+' + m.pb) : ''}<hr>
${ents(m.tr)}${m.ac2 && m.ac2.length ? `<h3>Actions</h3>${ents(m.ac2)}` : ''}${m.rx && m.rx.length ? `<h3>Reactions</h3>${ents(m.rx)}` : ''}${m.lg && m.lg.length ? `<h3>Legendary Actions</h3>${ents(m.lg)}` : ''}</article>`;
}
