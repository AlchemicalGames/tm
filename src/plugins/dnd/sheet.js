// The character sheet (TM0.9), the same on the DM table and on a player's own page. Rolls go through the play plug-in's
// dice (the DM table decides every result); changes to HP, slots, death saves and this turn's action economy are
// asked for through `set` (a player's page sends them to the DM; the DM applies them straight away). Rules help, never
// enforce: everything is a button the player can press or not, and every number can be changed.
import { ABILITIES, ABILITY_NAMES, SKILLS, applyHp, classKeyOf, deathSave, mod, rollRequest, sheetState, signed, slotsLeft } from '../../rules/character.js';
import { d20Of } from '../../rules/dice.js';
import { loadSpells } from '../../rules/srd/load.js';
import { markRules } from './tips.js';
import { acNow, itemsOf } from '../../rules/gear.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const ORD = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level'];

/**
 * Draw a sheet into `root`. o: { c (character), st: { hp, hpMax, thp, sh }, who: 'player' | 'dm', colour,
 *   roll(request) -> Promise<roll|null>, set({ hp?, thp?, sh? }), edit(), upload(), save(), note(text) }.
 * Returns { update(c, st) } to redraw with new data (keeps what is open and where it is scrolled).
 */
export function mountSheet(root, o) {
  const ui = { adv: 0, open: new Set(), all: false, srd: null, hpIn: '' };
  let c = o.c;
  let st = o.st;
  const sh = () => sheetState(st.sh);

  async function roll(what, extra = {}) {
    const req = { ...rollRequest(c, what), ...extra };
    if (ui.adv && req.dice.includes(20) && (what.k !== 'dmg' && what.k !== 'hd' && what.k !== 'death')) {
      req.adv = ui.adv;
      ui.adv = 0;
      draw();
    }
    return o.roll(req);
  }
  function setHp(amount) {
    const r = applyHp({ hp: st.hp, hpMax: st.hpMax, thp: st.thp || 0 }, amount);
    o.set({ hp: r.hp, thp: r.thp });
  }
  function useSlot(lvl, pact, spend) {
    const s = sh();
    if (pact) s.ps = Math.max(0, Math.min(c.pact.n, s.ps + (spend ? 1 : -1)));
    else s.sl[lvl] = Math.max(0, Math.min(c.slots[lvl], (s.sl[lvl] || 0) + (spend ? 1 : -1)));
    o.set({ sh: s });
  }
  /** Casting a levelled spell spends the lowest slot that can cast it (pact magic first when it can). */
  function cast(sp) {
    if (!sp.lvl) return;
    const free = slotsLeft(c, st.sh).filter((x) => x.lvl >= sp.lvl && x.used < x.n);
    if (!free.length) {
      o.note(`No slot left for ${sp.n}. The DM can still allow it.`);
      return;
    }
    const pick = free.find((x) => x.pact) || free[0];
    useSlot(pick.lvl, pick.pact, true);
    o.note(`${sp.n}: used a ${ORD[pick.lvl]} ${pick.pact ? 'pact ' : ''}slot.`);
  }

  function hdr() {
    const s = sh();
    const left = Math.max(0, c.speed - s.ft);
    const pct = c.speed ? Math.round((100 * left) / c.speed) : 0;
    const hpPct = st.hpMax ? Math.max(0, Math.min(100, (100 * st.hp) / st.hpMax)) : 0;
    const tPct = st.hpMax ? Math.min(100 - hpPct, (100 * (st.thp || 0)) / st.hpMax) : 0;
    return `<div class="hdr"><div class="av" style="background:${esc(o.colour || '#c99a4b')}">${esc(initials(c.nm))}</div>
<div><h3>${esc(c.nm)}</h3><div class="sub" style="margin:0">${esc([c.cls, c.race, c.bg].filter(Boolean).join(' · '))}</div></div></div>
<div class="top" style="margin-top:10px"><div class="stat" title="${esc(acNow(c, s).how)} (Gear below)"><b${acNow(c, s).lower ? ' style="color:#ff8a6a"' : ''}>${acNow(c, s).ac}</b><small>AC</small></div><div class="stat roll" data-r="init" title="Roll initiative"><b>${signed(c.init)}</b><small>Initiative</small></div>
<div class="stat"><b>${c.speed}</b><small>Speed ft</small></div><div class="stat"><b>${signed(c.prof)}</b><small>Proficiency</small></div></div>
<div class="hp"><div class="hpRow" style="justify-content:space-between"><span class="hpNum">${st.hp}<small> / ${st.hpMax} HP${st.thp ? ` · +${st.thp} temporary` : ''}</small></span>
<span style="font-size:12px;color:#9d998c">Hit dice ${Math.max(0, c.hdn - s.hd)}/${c.hdn} d${c.hdie}</span></div>
<div class="hpBar${hpPct <= 25 ? ' crit' : hpPct <= 50 ? ' low' : ''}"><i style="width:${hpPct}%"></i><u style="left:${hpPct}%;width:${tPct}%"></u></div>
<div class="hpRow"><input type="number" min="0" max="999" id="dnHpIn" placeholder="0" value="${esc(ui.hpIn)}" aria-label="Amount"><button data-hp="dmg">Damage</button><button data-hp="heal">Heal</button><button data-hp="temp" title="Set temporary hit points">Temp HP</button>
<button data-r="hd" title="Spend a Hit Die: roll it (plus Constitution) and heal that much"${c.hdn - s.hd > 0 ? '' : ' disabled'}>Hit Die</button></div></div>
${st.hp <= 0 ? death() : ''}
<h4>This turn<span class="sp"></span></h4>
<div class="turn"><button data-use="a" class="${s.a ? 'used' : ''}" title="Your action (click when used)">Action</button><button data-use="b" class="${s.b ? 'used' : ''}" title="Your bonus action">Bonus</button>
<button data-use="r" class="${s.r ? 'used' : ''}" title="Your reaction (comes back at the start of your turn)">Reaction</button>
<div class="move">Movement ${left} / ${c.speed} ft<div class="bar"><i style="width:${pct}%"></i></div></div></div>
<div class="advRow">Next d20: <button data-adv="0" class="${ui.adv === 0 ? 'on' : ''}">Normal</button><button data-adv="1" class="${ui.adv === 1 ? 'on' : ''}" title="Advantage: roll two d20s, keep the higher">Advantage</button><button data-adv="-1" class="${ui.adv === -1 ? 'on' : ''}" title="Disadvantage: roll two d20s, keep the lower">Disadvantage</button></div>`;
  }
  function death() {
    const [s, f] = sh().ds;
    const m = (n, cls) => [0, 1, 2].map((i) => `<i class="${i < n ? cls : ''}"></i>`).join('');
    return `<div class="death"><b>Down at 0 HP</b> — roll a <span class="dnRule" data-rule="death saving throw">death saving throw</span> at the start of each of your turns.
<div class="marks"><span class="mk">Successes ${m(s, 's')}</span><span class="mk">Failures ${m(f, 'f')}</span></div>
<button data-r="death" class="on">Roll death save</button> <button data-ds="reset" title="Clear the marks">Clear</button></div>`;
  }
  function abilities() {
    return `<h4>Abilities <span class="sp"></span><small style="text-transform:none;letter-spacing:0">click: check · bottom: save</small></h4><div class="abil">${ABILITIES.map((a) =>
      `<div class="ab"><div class="abT" data-r="check" data-a="${a}" title="${ABILITY_NAMES[a]} check" role="button" tabindex="0"><small>${a.toUpperCase()}</small><b>${signed(mod(c.ab[a]))}</b><span>${c.ab[a]}</span></div>
<div class="sv${c.svp.includes(a) ? ' p' : ''}" data-r="save" data-a="${a}" title="${ABILITY_NAMES[a]} saving throw${c.svp.includes(a) ? ' (proficient)' : ''}" role="button" tabindex="0">Save ${signed(c.sv[a])}</div></div>`).join('')}</div>`;
  }
  function skills() {
    return `<h4>Skills</h4><div class="skills">${SKILLS.map(([k, n]) =>
      `<div class="li" data-r="skill" data-s="${k}" title="${n} check"><span class="dot${c.ske.includes(k) ? ' e' : c.skp.includes(k) ? ' p' : ''}"></span><span class="n">${n}</span><span class="v">${signed(c.sk[k])}</span></div>`).join('')}</div>
<div class="note">Passive Perception ${c.pas.per} · Insight ${c.pas.ins} · Investigation ${c.pas.inv}${c.senses ? ' · ' + markRules(esc(c.senses)) : ''}</div>`;
  }
  function attacks() {
    if (!c.atk.length) return '';
    return `<h4>Attacks</h4><div class="atk">${c.atk.map((w, i) =>
      `<div class="n">${esc(w.n)}<small>${esc([w.dmg, w.notes].filter(Boolean).join(' · '))}</small></div>
<button data-r="atk" data-i="${i}" ${w.hit === null ? 'disabled' : ''} title="Attack roll">${w.hit === null ? '—' : signed(w.hit)}</button>
<button data-r="dmg" data-i="${i}" title="Damage roll">Damage</button><button data-r="crit" data-i="${i}" title="Critical hit: damage dice twice">Crit</button>`).join('')}</div>`;
  }
  function spells() {
    const S = slotsLeft(c, st.sh);
    if (!c.spells.length && !S.length && !c.sc) return '';
    const known = new Set(c.spells.map((s) => s.n.toLowerCase()));
    const desc = (n) => {
      if (!ui.srd) return '';
      const s = ui.srd.find((x) => x.n.toLowerCase() === n.toLowerCase());
      return s ? `${s.school} · ${s.time} · ${s.range} · ${s.comp} · ${s.dur}\n\n${s.text}${s.higher ? '\n\nAt higher levels. ' + s.higher : ''}` : '';
    };
    let h = `<h4>Spells<span class="sp"></span><label style="text-transform:none;letter-spacing:0;display:flex;gap:4px;align-items:center"><input type="checkbox" id="dnAll"${ui.all ? ' checked' : ''}> Show all</label></h4>`;
    if (c.sc) h += `<div class="note">${esc(c.sc.cls || 'Spellcasting')} · ${esc(c.sc.ab)} · save DC ${c.sc.dc} · <button data-r="spellAtk">Spell attack ${signed(c.sc.atk)}</button></div>`;
    if (S.length)
      h += `<div class="slots">${S.map((x) => `<span class="slot">${ORD[x.lvl]}${x.pact ? ' (pact)' : ''} ${Array.from({ length: x.n }, (_, i) =>
        `<button class="pip${i < x.n - x.used ? '' : ' used'}" data-slot="${x.lvl}" data-pact="${x.pact ? 1 : 0}" title="${i < x.n - x.used ? 'Spend' : 'Get back'} a slot"></button>`).join('')}</span>`).join('')}</div>`;
    const byLvl = {};
    for (const s of c.spells) (byLvl[s.lvl] ||= []).push({ ...s, mine: true });
    if (ui.all && ui.srd) {
      const cls = classKeyOf(c.cls);
      for (const s of ui.srd) if ((!cls || s.cls.includes(cls)) && !known.has(s.n.toLowerCase())) (byLvl[s.lvl] ||= []).push({ n: s.n, lvl: s.lvl, save: s.save ? s.save + ' save' : s.atk ? 'attack' : '', time: s.time, range: s.range, dur: s.dur, mine: false });
    }
    for (const L of Object.keys(byLvl).sort((a, b) => a - b)) {
      h += `<div class="lvlH">${ORD[L]}</div>`;
      for (const s of byLvl[L]) {
        const key = 'sp:' + s.n;
        const atk = /^[+-]\d+$/.test(s.save);
        h += `<div class="spl${s.mine ? '' : ' other'}"><div class="row1"><span class="n" data-open="${esc(key)}">${esc(s.n)}</span>
${s.mine && atk ? `<button data-r="spellAtk" title="Spell attack">${esc(s.save)}</button>` : ''}${s.mine && s.lvl > 0 ? `<button data-cast="${esc(s.n)}" title="Spend a slot to cast it">Cast</button>` : ''}</div>
<div class="meta">${esc([!atk && s.save, s.time, s.range, s.dur, s.src, s.notes].filter(Boolean).join(' · '))}</div>
${ui.open.has(key) ? `<div class="desc">${markRules(esc(desc(s.n) || (ui.srd ? 'Not in the SRD: see the player’s own sheet.' : 'Loading…')))}</div>` : ''}</div>`;
      }
    }
    return h;
  }
  // TM1.0.1 (B5): gear — the Equipment list from the PDF plus anything added here, each with an Equipped switch; AC,
  // speed and the bar follow what's on (saved in the sheet state, so the DM sees it too)
  function gear() {
    const items = itemsOf(c, sh());
    const g = acNow(c, sh());
    const on = new Set(g.eq);
    const warn = [g.slow ? 'Heavy armour without the Strength: −10 ft speed.' : '', g.stealth ? 'Disadvantage on Stealth in this armour.' : '',
      g.heavy && (c.feats || '').match(/\brage\b/i) ? 'Rage doesn’t work in heavy armour.' : ''].filter(Boolean);
    return `<h4>Gear<span class="sp"></span><small style="text-transform:none;letter-spacing:0">AC ${g.ac} · ${esc(g.how)}</small></h4>
<div class="gear">${items.map((it) => `<label class="gi ${it.kind}"><input type="checkbox" data-eq="${it.i}"${on.has(it.i) ? ' checked' : ''}> <span class="n">${esc(it.n)}${it.q > 1 ? ` ×${it.q}` : ''}</span><small>${it.kind === 'item' ? '' : it.kind}</small>${it.added ? `<button data-gdel="${it.i}" title="Remove">✕</button>` : ''}</label>`).join('') || '<div class="note">No equipment on this sheet.</div>'}</div>
<div class="hpRow"><input type="text" id="dnGearIn" maxlength="40" placeholder="Add an item (e.g. Shield)"><button data-gadd="1">Add</button></div>
${warn.length ? `<div class="note" style="color:#ffb4a8">${warn.map(esc).join(' ')}</div>` : ''}${g.other ? `<div class="note">Other bonuses from your sheet: ${g.other > 0 ? '+' : ''}${g.other} (counted while your armour is ${g.armour ? 'on' : 'off'}).</div>` : ''}
${o.dicePic ? `<h4>Your dice</h4><div class="hpRow">${o.dicePic.preview || ''}<button data-pic="up">Upload a picture</button>${o.dicePic.has ? '<button data-pic="rm">Remove</button>' : ''}</div>` : ''}`;
  }
  function extra() {
    let h = '';
    if (c.def) h += `<div class="note">${markRules(esc(c.def))}</div>`;
    if (c.feats) h += `<details${ui.open.has('feats') ? ' open' : ''} data-d="feats"><summary>Features &amp; traits</summary><div class="txt">${markRules(esc(c.feats))}</div></details>`;
    if (c.acts) h += `<details${ui.open.has('acts') ? ' open' : ''} data-d="acts"><summary>Actions</summary><div class="txt">${markRules(esc(c.acts))}</div></details>`;
    if (c.profs) h += `<details${ui.open.has('profs') ? ' open' : ''} data-d="profs"><summary>Proficiencies &amp; languages</summary><div class="txt">${esc(c.profs)}</div></details>`;
    return h;
  }
  function draw() {
    const y = root.scrollTop;
    const typing = document.activeElement && document.activeElement.id === 'dnHpIn' && root.contains(document.activeElement);
    root.innerHTML = `<div class="dnSheet">${hdr()}${abilities()}${skills()}${attacks()}${spells()}${gear()}${extra()}
<div class="foot">${o.edit ? '<button data-f="edit">Edit sheet</button>' : ''}${o.upload ? '<button data-f="upload" title="Read a new D&amp;D Beyond PDF (after a level-up)">New PDF…</button>' : ''}${o.save ? '<button data-f="save">Save as file</button>' : ''}</div></div>`;
    root.scrollTop = y;
    if (typing) { // TM1.0.1: keep the cursor in the HP box when the sheet is redrawn while typing
      const box = root.querySelector('#dnHpIn');
      if (box) box.focus();
    }
  }

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-r],[data-hp],[data-use],[data-adv],[data-slot],[data-cast],[data-open],[data-f],[data-ds],[data-eq],[data-gadd],[data-gdel],[data-pic]');
    if (!t || t.disabled) return;
    e.stopPropagation();
    const d = t.dataset;
    if (d.r) {
      if (d.r === 'crit') return roll({ k: 'dmg', i: +d.i, crit: true });
      if (d.r === 'atk' || d.r === 'dmg') return roll({ k: d.r, i: +d.i });
      if (d.r === 'hd') {
        const r = await roll({ k: 'hd' });
        if (r) {
          const s = sheetState(st.sh);
          s.hd = Math.min(c.hdn, s.hd + 1);
          o.set({ hp: Math.min(st.hpMax, st.hp + Math.max(0, r.total)), sh: s });
        }
        return;
      }
      if (d.r === 'death') {
        const r = await roll({ k: 'death' });
        if (!r) return;
        const out = deathSave(sh().ds, d20Of(r));
        const s = sheetState(st.sh);
        s.ds = out.ds;
        o.set(out.outcome === 'up' ? { hp: 1, sh: { ...s, ds: [0, 0] } } : { sh: s });
        o.note(out.outcome === 'up' ? 'A natural 20: you’re back up with 1 HP!' : out.outcome === 'stable' ? 'Three successes: you are stable.' : out.outcome === 'dead' ? 'Three failures. The DM decides what happens now.' : '');
        return;
      }
      return roll({ k: d.r, a: d.a, s: d.s });
    }
    if (d.hp) {
      const v = Math.max(0, Math.min(999, Math.round(+root.querySelector('#dnHpIn').value || 0)));
      ui.hpIn = '';
      if (d.hp === 'temp') o.set({ thp: v });
      else if (v) setHp(d.hp === 'dmg' ? -v : v);
      return;
    }
    if (d.use) {
      const s = sh();
      s[d.use] = s[d.use] ? 0 : 1;
      o.set({ sh: s });
      return;
    }
    if (d.adv !== undefined) {
      ui.adv = +d.adv;
      draw();
      return;
    }
    if (d.ds) {
      o.set({ sh: { ...sh(), ds: [0, 0] } });
      return;
    }
    if (d.slot) {
      const pip = t.classList.contains('used');
      useSlot(+d.slot, d.pact === '1', !pip);
      return;
    }
    if (d.cast) {
      cast(c.spells.find((s) => s.n === d.cast));
      return;
    }
    if (d.open) {
      if (ui.open.has(d.open)) ui.open.delete(d.open);
      else ui.open.add(d.open);
      if (!ui.srd) loadSpells().then((s) => {
        ui.srd = s;
        draw();
      });
      draw();
      return;
    }
    if (d.eq !== undefined) {
      // only one suit of armour at a time; the switch shows what was asked, the DM table's answer follows
      const items = itemsOf(c, sh());
      const eq = new Set(acNow(c, sh()).eq);
      const it = items[+d.eq];
      if (eq.has(it.i)) eq.delete(it.i);
      else {
        if (it.kind === 'armour') for (const x of items) if (x.kind === 'armour') eq.delete(x.i);
        eq.add(it.i);
      }
      o.set({ sh: { ...sh(), eq: [...eq] } });
      return;
    }
    if (d.gadd) {
      const v = String(root.querySelector('#dnGearIn').value || '').trim().slice(0, 40);
      if (v) o.set({ sh: { ...sh(), gx: [...(sh().gx || []), v].slice(0, 12) } });
      return;
    }
    if (d.gdel !== undefined) {
      const base = (c.gear || []).length;
      const s2 = sh();
      const k = +d.gdel - base;
      const eq = (s2.eq || acNow(c, s2).eq).filter((i) => i !== +d.gdel).map((i) => (i > +d.gdel ? i - 1 : i));
      o.set({ sh: { ...s2, gx: (s2.gx || []).filter((_, i) => i !== k), eq } });
      return;
    }
    if (d.pic && o.dicePic) return o.dicePic.set(d.pic === 'up');
    if (d.f === 'edit') o.edit();
    if (d.f === 'upload') o.upload();
    if (d.f === 'save') o.save();
  });
  root.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('role') === 'button') {
      e.preventDefault();
      e.target.click();
    }
  });
  root.addEventListener('contextmenu', (e) => {
    // right-click a dice button: roll it with advantage (rules help: a quick way, never forced)
    const t = e.target.closest('[data-r]');
    if (!t) return;
    e.preventDefault();
    ui.adv = 1;
    t.click();
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'dnAll') {
      ui.all = e.target.checked;
      if (ui.all && !ui.srd)
        loadSpells().then((s) => {
          ui.srd = s;
          draw();
        });
      draw();
    }
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'dnHpIn') ui.hpIn = e.target.value;
  });
  root.addEventListener('toggle', (e) => {
    const k = e.target.dataset && e.target.dataset.d;
    if (!k) return;
    if (e.target.open) ui.open.add(k);
    else ui.open.delete(k);
  }, true);
  draw();
  return {
    update(nc, nst, colour) {
      c = nc;
      st = nst;
      if (colour) o.colour = colour;
      draw();
    },
    get character() {
      return c;
    },
  };
}
