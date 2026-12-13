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

// TM1.25.3 (Hugh): the short stat block under the Add Creatures list: the numbers, then every action, reaction and
// legendary action as one line (to-hit, reach or range, damage; a save's DC, which only the DM's screen shows), traits
// by name with their words on hover.
const ab3 = { Strength: 'Str', Dexterity: 'Dex', Constitution: 'Con', Intelligence: 'Int', Wisdom: 'Wis', Charisma: 'Cha' };
/** One action's line: "+12, reach 10 ft · 2d10+7 piercing + 1d10 lightning", or its first words. */
export function actionGist(text) {
  const t = String(text || '');
  const bits = [];
  const hit = t.match(/([+-]\d+) to hit/);
  if (hit) bits.push(hit[1]);
  const rr = t.match(/(reach|range) ([\d/]+) ft/);
  if (rr) bits.push(`${rr[1]} ${rr[2]} ft`);
  const save = t.match(/DC (\d+) (\w+) saving throw/);
  if (save) bits.push(`DC ${save[1]} ${ab3[save[2]] || save[2]} save`);
  const dmg = [...t.matchAll(/\((\d+d\d+(?:\s*[+−-]\s*\d+)?)\)\s+(\w+) damage/g)].map((d) => `${d[1].replace(/\s+/g, '')} ${d[2]}`);
  if (dmg.length) bits.push(dmg.join(' + '));
  if (bits.length) return bits.join(' · ');
  const first = t.split(/(?<=\.)\s/)[0];
  return first.length > 90 ? first.slice(0, 88) + '…' : first;
}
export const PREVIEW_CSS = `.sbp{font:12px/1.4 'IBM Plex Sans',system-ui,sans-serif;color:var(--text,#e6e2d6)}.sbp h4{margin:0;font:600 14px/1.25 'IBM Plex Sans',system-ui,sans-serif;color:var(--text,#e6e2d6)}
.sbp .sub{color:var(--muted,#b9b4a6);font-style:italic;margin:0 0 4px}.sbp .nums{display:flex;flex-wrap:wrap;gap:2px 12px;margin:2px 0}.sbp .nums b,.sbp .k{color:var(--muted,#b9b4a6);font-weight:600}
.sbp .abs{display:grid;grid-template-columns:repeat(6,1fr);text-align:center;margin:5px 0;padding:3px 0;border-block:1px solid var(--line,#333)}.sbp .abs b{display:block;font-size:10px;color:var(--muted,#b9b4a6)}
.sbp p{margin:1px 0}.sbp h5{margin:7px 0 2px;font:600 10.5px/1.2 'IBM Plex Sans',system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--accent,#e3ad45)}
.sbp .act{display:flex;gap:6px}.sbp .act b{flex:none;color:var(--text,#e6e2d6)}.sbp .act span{color:var(--muted,#b9b4a6)}.sbp .trs{display:flex;flex-wrap:wrap;gap:3px}.sbp .trs span{border:1px solid var(--line,#333);border-radius:5px;padding:0 5px;cursor:help}`;
/** The short stat block (`hpNow`: a creature on the board's current hit points). */
export function statPreviewHtml(m, hpNow) {
  if (!m) return '';
  const line = (k, v) => (v ? `<p><span class="k">${k}</span> ${esc(v)}</p>` : '');
  const acts = (h, L) => (Array.isArray(L) && L.length ? `<h5>${h}</h5>` + L.map(([n, t]) => `<p class="act" title="${esc(t)}"><b>${esc(n)}</b><span>${esc(actionGist(t))}</span></p>`).join('') : '');
  const hp = m.inf ? '∞' : `${hpNow !== undefined ? `${hpNow} / ` : ''}${m.hp}${m.hd ? ` (${m.hd})` : ''}`;
  return `<div class="sbp"><h4>${esc(m.n)}</h4><p class="sub">${esc(SIZE[m.z] || m.z)} ${esc(m.t)}${m.a ? `, ${esc(m.a)}` : ''}</p>
<div class="nums"><span><b>AC</b> ${esc(String(m.ac).split(' (')[0])}</span><span><b>HP</b> ${esc(hp)}</span><span><b>Speed</b> ${esc(m.sp)}</span><span><b>CR</b> ${esc(m.cr)}</span></div>
<div class="abs">${(m.ab || []).map((s, i) => `<div><b>${AB[i]}</b>${s} (${mod(s)})</div>`).join('')}</div>
${line('Saves', m.sv)}${line('Skills', m.sk)}${line('Vulnerable', m.vu)}${line('Resists', m.re)}${line('Immune', m.im)}${line('Condition immune', m.ci)}${line('Senses', m.se)}${line('Languages', m.la)}
${Array.isArray(m.tr) && m.tr.length ? `<h5>Traits</h5><div class="trs">${m.tr.map(([n, t]) => `<span title="${esc(t)}">${esc(n)}</span>`).join('')}</div>` : ''}${acts('Actions', m.ac2)}${acts('Bonus actions', m.ba)}${acts('Reactions', m.rx)}${acts('Legendary actions', m.lg)}</div>`;
}
