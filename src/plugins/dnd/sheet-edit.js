// @ts-check
// The in-app character sheet: fill in a character by hand (the fallback when there's no D&D Beyond PDF), or
// change one that was imported. A sheet made here works out saves, skills and passives from the scores; an imported
// one keeps the bonuses D&D Beyond worked out (they include magic items and features) unless the scores change.
import { ABILITIES, SKILLS, cleanCharacter, levelOf, recompute } from '../../rules/character.js';
import { esc } from '../../ui/html.js';

export function mountEditor(root, c0, { save, cancel }) {
  const c = structuredClone(c0);
  const rows = (list, make) => list.map(make).join('');
  root.innerHTML = `<div class="dnSheet"><div class="edit"><h3>${c0.nm ? 'Edit ' + esc(c0.nm) : 'New character'}</h3>
<label>Name</label><input data-k="nm" maxlength="40" value="${esc(c.nm)}">
<div class="g2"><div><label>Class and level</label><input data-k="cls" maxlength="60" value="${esc(c.cls)}" placeholder="e.g. Fighter 3"></div><div><label>Species / race</label><input data-k="race" maxlength="40" value="${esc(c.race)}"></div></div>
<div class="g3"><div><label>Armour Class</label><input data-k="ac" type="number" min="0" max="40" value="${c.ac}"></div><div><label>Max HP</label><input data-k="hp" type="number" min="1" max="999" value="${c.hp}"></div><div><label>Speed (ft)</label><input data-k="speed" type="number" min="0" max="200" value="${c.speed}"></div></div>
<div class="g3"><div><label>Hit die</label><select data-k="hdie">${[6, 8, 10, 12].map((d) => `<option value="${d}"${c.hdie === d ? ' selected' : ''}>d${d}</option>`).join('')}</select></div>
<div><label>Spell ability</label><select data-k="scab"><option value="">None</option>${ABILITIES.map((a) => `<option${c.sc && c.sc.ab === a.toUpperCase() ? ' selected' : ''}>${a.toUpperCase()}</option>`).join('')}</select></div>
<div><label>Spell DC / attack</label><div class="g2"><input data-k="scdc" type="number" value="${c.sc ? c.sc.dc : ''}" placeholder="DC"><input data-k="scatk" type="number" value="${c.sc ? c.sc.atk : ''}" placeholder="+"></div></div></div>
<label>Ability scores</label><div class="g6">${ABILITIES.map((a) => `<div><small>${a.toUpperCase()}</small><input data-ab="${a}" type="number" min="1" max="30" value="${c.ab[a]}"></div>`).join('')}</div>
<label>Saving throw proficiencies</label><div class="chk">${ABILITIES.map((a) => `<label><input type="checkbox" data-svp="${a}"${c.svp.includes(a) ? ' checked' : ''}>${a.toUpperCase()}</label>`).join('')}</div>
<label>Skill proficiencies <small>(tick twice for expertise: the second box)</small></label><div class="chk">${rows(SKILLS, ([k, n]) => `<label><input type="checkbox" data-skp="${k}"${c.skp.includes(k) ? ' checked' : ''}><input type="checkbox" data-ske="${k}"${c.ske.includes(k) ? ' checked' : ''} title="Expertise">${n}</label>`)}</div>
<label>Attacks <small>(name, to hit, damage)</small></label><div id="dnAtk">${rows(c.atk, (w, i) => `<div class="rowE" data-row="${i}"><input data-w="n" value="${esc(w.n)}"><input data-w="hit" type="number" value="${w.hit ?? ''}"><input data-w="dmg" value="${esc(w.dmg)}" placeholder="1d8+3 slashing"><button data-del="atk" data-i="${i}" title="Remove">×</button></div>`)}</div><button data-add="atk">Add an attack</button>
<label>Spells <small>(name, level 0 = cantrip)</small></label><div id="dnSp">${rows(c.spells, (s, i) => `<div class="rowS" data-row="${i}"><input data-s="n" value="${esc(s.n)}"><input data-s="lvl" type="number" min="0" max="9" value="${s.lvl}"><button data-del="sp" data-i="${i}" title="Remove">×</button></div>`)}</div><button data-add="sp">Add a spell</button>
<label>Spell slots by level</label><div class="g6" style="grid-template-columns:repeat(9,1fr)">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((L) => `<div><small>${L}</small><input data-slot="${L}" type="number" min="0" max="9" value="${c.slots[L] || 0}"></div>`).join('')}</div>
<label>Features and notes</label><textarea data-k="feats" rows="6">${esc(c.feats)}</textarea>
<div class="foot"><button class="on" data-f="save">Save</button><button data-f="cancel">Cancel</button></div></div></div>`;
  const collect = () => {
    const q = (sel) => root.querySelector(sel);
    const v = (k) => q(`[data-k="${k}"]`).value;
    const out = { ...c, nm: v('nm'), cls: v('cls'), race: v('race'), ac: +v('ac'), hp: +v('hp'), speed: +v('speed'), hdie: +v('hdie'), feats: v('feats') };
    out.lvl = levelOf(out.cls);
    out.hdn = c.hdn && out.lvl === c0.lvl ? c.hdn : out.lvl;
    for (const a of ABILITIES) out.ab = { ...out.ab, [a]: +q(`[data-ab="${a}"]`).value };
    out.svp = ABILITIES.filter((a) => q(`[data-svp="${a}"]`).checked);
    out.skp = SKILLS.map(([k]) => k).filter((k) => q(`[data-skp="${k}"]`).checked || q(`[data-ske="${k}"]`).checked);
    out.ske = SKILLS.map(([k]) => k).filter((k) => q(`[data-ske="${k}"]`).checked);
    out.atk = [...root.querySelectorAll('#dnAtk .rowE')].map((r) => ({ n: r.querySelector('[data-w="n"]').value, hit: r.querySelector('[data-w="hit"]').value, dmg: r.querySelector('[data-w="dmg"]').value, notes: '' }));
    out.spells = [...root.querySelectorAll('#dnSp .rowS')].map((r) => ({ n: r.querySelector('[data-s="n"]').value, lvl: +r.querySelector('[data-s="lvl"]').value }));
    out.slots = {};
    for (let L = 1; L <= 9; L++) out.slots[L] = +q(`[data-slot="${L}"]`).value;
    const ab = v('scab');
    out.sc = ab ? { ab, dc: +v('scdc') || 0, atk: +v('scatk') || 0, cls: c.sc ? c.sc.cls : '' } : null;
    if (!out.sc && c.pact) out.pact = null;
    const scoresChanged = ABILITIES.some((a) => out.ab[a] !== c0.ab[a]) || out.lvl !== c0.lvl || String(out.svp) !== String(c0.svp) || String(out.skp) !== String(c0.skp) || String(out.ske) !== String(c0.ske);
    return out.src === 'sheet' || scoresChanged ? recompute(out) : cleanCharacter(out);
  };
  root.onclick = (e) => {
    const t = e.target.closest('[data-f],[data-add],[data-del]');
    if (!t) return;
    const d = t.dataset;
    if (d.f === 'cancel') return cancel();
    if (d.f === 'save') {
      const out = collect();
      if (!out) {
        root.querySelector('[data-k="nm"]').focus();
        return;
      }
      return save(out);
    }
    if (d.add === 'atk') {
      root.querySelector('#dnAtk').insertAdjacentHTML('beforeend', '<div class="rowE"><input data-w="n" placeholder="Name"><input data-w="hit" type="number" placeholder="+"><input data-w="dmg" placeholder="1d8+3 slashing"><button data-del="atk" title="Remove">×</button></div>');
    }
    if (d.add === 'sp') {
      root.querySelector('#dnSp').insertAdjacentHTML('beforeend', '<div class="rowS"><input data-s="n" placeholder="Spell"><input data-s="lvl" type="number" min="0" max="9" value="1"><button data-del="sp" title="Remove">×</button></div>');
    }
    if (d.del) t.parentElement.remove();
  };
}
