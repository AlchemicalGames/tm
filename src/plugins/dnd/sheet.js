// @ts-check
// The character sheet , the same on the DM table and on a player's own page. Rolls go through the play plug-in's
// dice (the DM table decides every result); changes to HP, slots, death saves and this turn's action economy are
// asked for through `set` (a player's page sends them to the DM; the DM applies them straight away). Rules help, never
// enforce: everything is a button the player can press or not, and every number can be changed.
import { byName } from '../../rules/lookup.js';
import { ABILITIES, ABILITY_NAMES, SKILLS, classKeyOf, deathSave, hitDice, mod, rollRequest, sheetState, signed, slotsLeft, spendHitDie } from '../../rules/character.js';
import { applyHp } from '../../rules/hit-points.js';
import { acMods, acWith, rollMods, shapeAc } from '../../rules/effects.js';
import { withScores } from '../../rules/scores.js';
import { fxWords } from '../../rules/blocks/fx.js';
import { ITEM_CHARS, MAX_GIFTS } from '../../rules/sheet-state.js';
import { BAR } from './bar-state.js';
import { CLS } from '../../rules/blocks/cls.js';
import { d20Of } from '../../rules/dice.js';
import { loadSpells } from '../../rules/srd/load.js';
import { markRules } from './tips.js';
import { acNow, itemsOf } from '../../rules/gear.js';
import { characterSlots, edgeOf, resourcesOf } from '../../rules/actions.js';
import { conditionName } from '../../rules/condition-rules.js';
import { esc } from '../../ui/html.js';
import { effectIconSvg, iconKey } from '../../ui/effect-icons.js';

/** What a feat adds to initiative that the sheet's number doesn't have (class-read.js initPlus). */
const initMore = (c) => (CLS.read && CLS.read.initPlus ? CLS.read.initPlus(c) : null);
const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const SV = (d, w = 15) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  d20: SV('M12 2l9 5v10l-9 5-9-5V7zM12 22V12M3 7l9 5 9-5', 14), d20s: SV('M12 2l9 5v10l-9 5-9-5V7z', 10), die: SV('M5 4h14v16H5zM9 8.5h.01M15 15.5h.01M12 12h.01'),
  burst: SV('M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3'), minus: SV('M5 12h14'), plus: SV('M12 5v14M5 12h14'),
  shield: SV('M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z'), spark: SV('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'),
  edit: SV('M4 20l4-1 11-11-3-3L5 16z'), up: SV('M12 19V5M6 11l6-6 6 6', 12), down: SV('M12 5v14M6 13l6 6 6-6', 12),
};
const ORD = ['Cantrips', '1st level', '2nd level', '3rd level', '4th level', '5th level', '6th level', '7th level', '8th level', '9th level'];

/**
 * Draw a sheet into `root`. o: { c (character), st: { hp, hpMax, thp, sh }, who: 'player' | 'dm', colour,
 *   roll(request) -> Promise<roll|null>, set({ hp?, thp?, sh? }), edit, upload, save, note(text) }.
 * Returns { update(c, st) } to redraw with new data (keeps what is open and where it is scrolled).
 */
export function mountSheet(root, o) {
  const ui = { adv: 0, open: new Set(), all: false, srd: null, hpIn: '', tab: 'stats', menu: false };
  let own = o.c; // the sheet itself; `c` is it with what its items and effects do to its scores
  let st = o.st;
  let c = own;
  const now = () => (c = withScores(own, o.tok && o.tok(), st.sh));
  now();
  const sh = () => sheetState(st.sh);

  async function roll(what, extra = {}) {
    now();
    /** @type {any} */
    const req = { ...rollRequest(c, what), ...extra };
    const t = o.tok && o.tok();
    // checks and saves are slots too (actions.slots.json): lasting effects change them as they change the bar's
    // rolls (Bless and Bane, Guidance and Help, then used up; Aura of Protection; Reliable Talent…)
    const kind = what.k === 'skill' ? 'check' : what.k;
    const more = kind === 'init' ? initMore(c) : null;
    if (more) req.bonus = [...(req.bonus || []), more];
    if (t && ['check', 'save', 'init'].includes(kind)) {
      const f = rollMods(t, kind, what.s || what.a || '', null, null, c);
      if (what.s === 'stealth' && acNow(c, sh(), mageOn()).stealth) f.dis.push('armour');
      const edge = edgeOf(f.adv, f.dis);
      if (edge.why.length) req.adv = edge.adv;
      req.bonus = [...(req.bonus || []), ...(f.bonus || [])].slice(0, 6);
      for (const d of f.dice) {
        req.dice = [...req.dice, d.n];
        if (d.sign < 0) req.neg = [...(req.neg || []), req.dice.length - 1];
        if (d.use && o.setCond) o.setCond(d.use, false);
      }
      const plus = f.dice.map((d) => d.k);
      if (plus.length) req.label = `${req.label} + ${plus.join(', ')}`.slice(0, 80);
      if (f.fail) req.label = `${req.label} (fails: ${f.fail})`.slice(0, 80);
      if (f.rr) req.rr = f.rr;
      if (f.mn) req.mn = f.mn;
      if (o.setCond) for (const m of f.used || []) o.setCond(m, false);
    }
    if (!ui.adv && +document.body.dataset.nextAdv) ui.adv = +document.body.dataset.nextAdv; // set in Tools
    if (ui.adv && req.dice.includes(20) && (what.k !== 'dmg' && what.k !== 'hd' && what.k !== 'death')) {
      req.adv = ui.adv;
      ui.adv = 0;
      if (document.body.dataset.nextAdv) {
        delete document.body.dataset.nextAdv;
        dispatchEvent(new Event('tm1:nextd20'));
      }
      draw();
    }
    const r = await o.roll(req);
    // Bardic Inspiration on a check: added after the d20 is seen, from the bar's own chip
    if (r && kind === 'check' && t && (t.cond || []).includes('inspired')) import('./bar-flow.js').then((m) => { const A = BAR.actor && BAR.actor(); if (A && A.t.id === t.id) m.inspireCheck(A, r, req.label); }).catch(() => {});
    return r;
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

  // the top stays put — who, AC / initiative / speed / proficiency, HP with damage, heal,
  // temporary HP and hit die as icons, resources in the Action bar's colours and the next d20; then five tabs.
  const mageOn = () => { // Mage Armor on the token sets the base AC
    const t = o.tok && o.tok();
    return !!(t && (t.cond || []).includes('marmor'));
  };
  // the AC with everything that changes it now (a ring, Shield of Faith…), as the Action bar shows it
  function acOf() {
    const t = o.tok && o.tok();
    const g = { ...acNow(c, sh(), mageOn()), ...shapeAc(t) };
    const m = t ? acMods(t, 0, g) : { v: 0, why: [] };
    return { ...g, ac: acWith(g.ac, m), how: g.how + (m.why.length ? ' · ' + m.why.join(', ') : '') };
  }
  const shape = () => ((o.tok && o.tok()) || {}).shp || null; // Wild Shape, Polymorph
  function hdr() {
    const s = sh();
    const ac = acOf();
    const tot = Math.max(1, st.hpMax + (st.thp || 0));
    const hpPct = Math.max(0, Math.min(100, (100 * st.hp) / tot));
    const tPct = Math.min(100 - hpPct, (100 * (st.thp || 0)) / tot);
    const res = resourcesOf(c).filter((r) => r.max > 0).map((r) => {
      const left = Math.max(0, r.max - ((s.rs || {})[r.id] || 0));
      if (r.max >= 99) return `<span class="rs" title="${esc(r.n)}: unlimited">${esc(r.n)} <em>∞</em></span>`;
      const dots = r.max > 8 ? `<em>${left}/${r.max}</em>` : Array.from({ length: r.max }, (_, i) => `<i class="o ${r.kind || 'g'}${i < left ? '' : ' e'}"></i>`).join('');
      return `<span class="rs" title="${esc(r.n)}: ${left} of ${r.max} left (back on a ${r.per} rest)">${esc(r.n)} ${dots}</span>`;
    });
    const slots = slotsLeft(c, st.sh).map((x) => `<span class="rs" title="${ORD[x.lvl]}${x.pact ? ' pact' : ''} spell slots: ${x.n - x.used} of ${x.n} left">${x.lvl}${x.pact ? 'p' : ''} ${Array.from({ length: x.n }, (_, i) => `<i class="o b${i < x.n - x.used ? '' : ' e'}"></i>`).join('')}</span>`);
    return `<div class="hdr"><div class="av" style="background:${esc(o.colour || '#c99a4b')}">${esc(initials(c.nm))}</div>
<div class="who"><h3>${esc(c.nm)}</h3><div class="sub" style="margin:0">${esc([c.cls, c.race, c.bg].filter(Boolean).join(' · '))}</div></div>
${o.edit || o.upload || o.save ? `<button class="ic" data-f="menu" title="Edit sheet, New PDF, Save as file" aria-label="Sheet menu" aria-expanded="${!!ui.menu}">${I.edit}</button>` : ''}${ui.menu ? `<div class="pmenu" role="menu">${o.edit ? '<button data-f="edit" role="menuitem">Edit sheet</button>' : ''}${o.upload ? '<button data-f="upload" role="menuitem" title="Read a new D&amp;D Beyond PDF (after a level-up)">New PDF…</button>' : ''}${o.save ? '<button data-f="save" role="menuitem">Save as file</button>' : ''}</div>` : ''}</div>
<div class="top"><div class="stat" title="${esc(ac.how)} (Gear tab)"><b${ac.lower ? ' style="color:#ff8a6a"' : ''}>${ac.ac}</b><small>AC</small></div><div class="stat roll" data-r="init" title="Roll initiative" role="button" tabindex="0"><b>${signed(c.init + (initMore(c) || { v: 0 }).v)}</b><small>Init ${I.d20s}</small></div>
<div class="stat"><b>${shape() ? shape().spd : c.speed}</b><small>Speed ft</small></div><div class="stat"><b>${signed(c.prof)}</b><small>Prof.</small></div></div>
<div class="hp"><div class="hpRow" style="justify-content:space-between"><span class="hpNum">${st.hp}<small> / ${st.hpMax} HP${st.thp ? ` · +${st.thp} temporary` : ''}</small></span>
<span class="hd">Hit dice ${hitDice(c, s).map((x) => `${x.left}/${x.n} d${x.d}`).join(' · ')}</span></div>
<div class="hpBar"><i style="width:${hpPct}%"></i><u style="left:${hpPct}%;width:${tPct}%"></u></div>
<div class="hpRow"><input type="number" min="0" max="999" id="dnHpIn" placeholder="0" value="${esc(ui.hpIn)}" aria-label="Amount"><button class="ic dmg" data-hp="dmg" title="Take this much damage (temporary HP goes first)" aria-label="Damage">${I.minus}</button><button class="ic heal" data-hp="heal" title="Heal this much" aria-label="Heal">${I.plus}</button><button class="ic tmp" data-hp="temp" title="Set temporary hit points to this" aria-label="Temp HP">${I.shield}</button>
${hitDice(c, s).map((x, i, L) => `<button class="ic" data-r="hd" data-d="${x.d}" title="Spend a Hit Die (d${x.d}): roll it (plus Constitution) and heal that much" aria-label="Hit Die${L.length > 1 ? ` d${x.d}` : ''}"${x.left > 0 ? '' : ' disabled'}>${L.length > 1 ? `<small>d${x.d}</small>` : I.die}</button>`).join('')}</div></div>
${res.length || slots.length ? `<div class="rsRow">${[...slots, ...res].join('')}</div>` : ''}
${st.hp <= 0 ? death() : ''}`;
  }
  // conditions on the token as chips (add / remove, turns left), and Inspiration (spend it for advantage
  // on the next d20: the dice glow); the same as the token menu, through the DM table
  function conds() {
    const t = o.tok && o.tok();
    const M = o.condMap && o.condMap();
    if (!t || !M) return '';
    const now = o.now ? o.now() : 0;
    const chips = (t.cond || []).filter((k) => M[k] && k !== 'dead').map((k) => {
      const end = !(t.cte && t.cte[k]) && t.cdu && t.cdu[k]; // (one that ends with a turn has no number)
      const left = end && now ? Math.max(1, Math.ceil((end - now) / 6)) : 0;
      return `<span class="cnd" style="--c:${esc(M[k][3])}" title="${esc(conditionName(t, k, M[k][1]))}${left ? ` — ${left} turn${left === 1 ? '' : 's'} left` : ''}">${effectIconSvg(iconKey(k), M[k][3], 12) || '<i></i>'}${esc(conditionName(t, k, M[k][1]))}${left ? `<em>${left}</em>` : ''}<button data-cnd="${esc(k)}" aria-label="Remove ${esc(M[k][1])}"${k === 'exhaustion' ? ' title="One level less"' : ''}>×</button></span>`;
    }).join('');
    const add = `<select data-cadd aria-label="Add a condition"><option value="">+ Condition</option>${Object.values(M).filter((x) => (x[0] === 'exhaustion' || !(t.cond || []).includes(x[0])) && x[0] !== 'dead' && x[0] !== 'bloodied').map((x) => `<option value="${esc(x[0])}">${esc(x[1])}${(t.cond || []).includes(x[0]) ? ' (one more level)' : ''}</option>`).join('')}</select>`;
    const I2 = o.insp ? o.insp() : null;
    const insp = I2 ? `<button class="insp${I2.armed ? ' on' : ''}" data-insp="1" ${I2.has ? '' : 'disabled'} title="${I2.has ? (I2.armed ? 'Inspiration will be spent on your next d20 (advantage). Click to keep it.' : I2.dm ? 'Inspiration: click to take it back' : 'Spend inspiration: your next d20 rolls with advantage') : I2.dm ? 'Give inspiration' : 'No inspiration (the DM gives it)'}">★ Inspiration</button>` : '';
    const also = t ? fxWords(t, c.speed) : []; // flying, one size larger, darkvision… while they last
    return `<h4>Conditions</h4><div class="cndRow">${chips || '<span class="note" style="margin:0 6px 0 0">None now.</span>'}${add}</div>${also.length ? `<div class="note fxNow">Now: ${esc(also.join(' · '))}</div>` : ''}`;
  }
  function death() {
    if (sh().ds[0] >= 3) return '<div class="death"><b>Stable at 0 HP</b> — unconscious, with no more death saves to roll.</div>'; // (secret death saves too: that much everyone may know)
    if (o.secretDs && o.secretDs()) return '<div class="death"><b>Down at 0 HP</b> — roll a <span class="dnRule" data-rule="death saving throw">death saving throw</span> at the start of each of your turns. The DM keeps count.<br><button data-r="death" class="on">Roll death save</button></div>';
    const [s, f] = sh().ds;
    const m = (n, cls) => [0, 1, 2].map((i) => `<i class="${i < n ? cls : ''}"></i>`).join('');
    return `<div class="death"><b>Down at 0 HP</b> — roll a <span class="dnRule" data-rule="death saving throw">death saving throw</span> at the start of each of your turns.
<div class="marks"><span class="mk">Successes ${m(s, 's')}</span><span class="mk">Failures ${m(f, 'f')}</span></div>
<button data-r="death" class="on">Roll death save</button> <button data-ds="reset" title="Clear the marks">Clear</button></div>`;
  }
  function abilities() {
    return `<h4>Abilities <span class="sp"></span><small style="text-transform:none;letter-spacing:0">click Check or Save to roll it</small></h4><div class="abil">${ABILITIES.map((a) =>
      `<div class="ab"><small>${a.toUpperCase()} <span>${c.ab[a]}</span></small><div class="abB"><div class="abT" data-r="check" data-a="${a}" title="Roll a ${ABILITY_NAMES[a]} check" role="button" tabindex="0"><b>${signed(mod(c.ab[a]))}</b><i>Check</i></div>
<div class="sv${c.svp.includes(a) ? ' p' : ''}" data-r="save" data-a="${a}" title="Roll a ${ABILITY_NAMES[a]} saving throw${c.svp.includes(a) ? ' (proficient)' : ''}" role="button" tabindex="0"><b>${signed(c.sv[a])}</b><i>Save</i></div></div></div>`).join('')}</div>`;
  }
  function skills() {
    const ABB = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
    return `<h4>Skills<span class="sp"></span><small style="text-transform:none;letter-spacing:0"><i class="dot p"></i> proficient <i class="dot e" style="margin-left:8px"></i> expertise</small></h4><div class="skills">${SKILLS.map(([k, n, ab]) => {
      const p = c.ske.includes(k) ? ' e' : c.skp.includes(k) ? ' p' : '';
      return `<div class="li${p ? ' pr' : ''}"><span class="dot${p}"${p === ' e' ? ' title="Expertise: double proficiency"' : p ? ' title="Proficient"' : ''}></span><span class="n">${n}</span><small>${ABB[ab] || ''}</small><span class="v">${signed(c.sk[k])}</span><button class="ic r" data-r="skill" data-s="${k}" title="Roll ${n}" aria-label="Roll ${n}">${I.d20}</button></div>`;
    }).join('')}</div>
<div class="note">Passive Perception ${c.pas.per} · Insight ${c.pas.ins} · Investigation ${c.pas.inv}${c.senses ? ' · ' + markRules(esc(c.senses)) : ''}</div>`;
  }
  function attacks() {
    if (!c.atk.length) return '';
    return `<h4>Attacks</h4><div class="atk">${c.atk.map((w, i) =>
      `<div class="n">${esc(w.n)}<small>${esc([w.dmg, w.notes].filter(Boolean).join(' · '))}</small></div>
${w.hit === null ? '<span class="nohit" title="No attack roll on the sheet for this one">no roll</span>' : `<button class="hit" data-r="atk" data-i="${i}" title="Attack roll" aria-label="Attack roll ${signed(w.hit)}">${I.d20}${signed(w.hit)}</button>`}
<button class="ic" data-r="dmg" data-i="${i}" title="Damage roll" aria-label="Damage">${I.die}</button><button class="ic crit" data-r="crit" data-i="${i}" title="Critical hit: damage dice twice" aria-label="Critical hit">${I.burst}</button>`).join('')}</div>`;
  }
  function spells() {
    const S = slotsLeft(c, st.sh);
    if (!c.spells.length && !S.length && !c.sc) return '';
    const known = new Set(c.spells.map((s) => s.n.toLowerCase()));
    const desc = (n) => {
      if (!ui.srd) return '';
      const s = byName(ui.srd, n);
      return s ? `${s.school} · ${s.time} · ${s.range} · ${s.comp} · ${s.dur}\n\n${s.text}${s.higher ? '\n\nAt higher levels. ' + s.higher : ''}` : '';
    };
    let h = `<h4>Spells<span class="sp"></span><label style="text-transform:none;letter-spacing:0;display:flex;gap:4px;align-items:center"><input type="checkbox" id="dnAll"${ui.all ? ' checked' : ''}> Show all</label></h4>`;
    if (c.sc) h += `<div class="note">${esc(c.sc.cls || 'Spellcasting')} · ${esc(c.sc.ab)} · save DC ${c.sc.dc} · <button data-r="spellAtk">Spell attack ${signed(c.sc.atk)}</button></div>`;
    const pips = (L) => S.filter((x) => x.lvl === +L).map((x) => `<span class="slot">${x.pact ? 'pact ' : ''}${Array.from({ length: x.n }, (_, i) =>
      `<button class="pip${i < x.n - x.used ? '' : ' used'}" data-slot="${x.lvl}" data-pact="${x.pact ? 1 : 0}" title="${i < x.n - x.used ? 'Spend' : 'Get back'} a slot" aria-label="${i < x.n - x.used ? 'Spend' : 'Get back'} a ${ORD[x.lvl]} slot"></button>`).join('')}</span>`).join('');
    const byLvl = {};
    for (const s of c.spells) (byLvl[s.lvl] ||= []).push({ ...s, mine: true });
    if (ui.all && ui.srd) {
      const cls = classKeyOf(c.cls);
      for (const s of ui.srd) if ((!cls || s.cls.includes(cls)) && !known.has(s.n.toLowerCase())) (byLvl[s.lvl] ||= []).push({ n: s.n, lvl: s.lvl, save: s.save ? s.save + ' save' : s.atk ? 'attack' : '', time: s.time, range: s.range, dur: s.dur, mine: false });
    }
    for (const x of S) byLvl[x.lvl] ||= [];
    for (const L of Object.keys(byLvl).sort((a, b) => +a - +b)) {
      h += `<div class="lvlH">${ORD[L]}${pips(L)}</div>`;
      for (const s of byLvl[L]) {
        const key = 'sp:' + s.n;
        const atk = /^[+-]\d+$/.test(s.save);
        h += `<div class="spl${s.mine ? '' : ' other'}"><div class="row1"><span class="n" data-open="${esc(key)}">${esc(s.n)}</span>
${s.mine && atk ? `<button data-r="spellAtk" title="Spell attack">${esc(s.save)}</button>` : ''}${s.mine && s.lvl > 0 ? `<button class="ic cast" data-cast="${esc(s.n)}" title="Cast it: spends the lowest slot that can" aria-label="Cast ${esc(s.n)}">${I.spark}</button>` : ''}</div>
<div class="meta">${esc([!atk && s.save, s.time, s.range, s.dur, s.src, s.notes].filter(Boolean).join(' · '))}</div>
${ui.open.has(key) ? `<div class="desc">${markRules(esc(desc(s.n) || (ui.srd ? 'Not in the SRD: see the player’s own sheet.' : 'Loading…')))}</div>` : ''}</div>`;
      }
    }
    return h;
  }
  // gear — the Equipment list from the PDF plus anything added here, each with an Equipped switch; AC,
  // speed and the bar follow what's on (saved in the sheet state, so the DM sees it too)
  function gear() {
    const items = itemsOf(c, sh());
    const g = acOf();
    const on = new Set(g.eq);
    const warn = [g.slow ? 'Heavy armour without the Strength: −10 ft speed.' : '', g.stealth ? 'Disadvantage on Stealth in this armour.' : '',
      g.heavy && (c.feats || '').match(/\brage\b/i) ? 'Rage doesn’t work in heavy armour.' : ''].filter(Boolean);
    return `<h4>Armour Class ${g.ac}</h4><div class="note" style="margin:0 0 6px">${esc(g.how)}</div>
<div class="gear">${items.map((it) => `<label class="gi ${it.kind}"><input type="checkbox" data-eq="${it.i}"${on.has(it.i) ? ' checked' : ''}> <span class="n">${esc(it.n)}${it.q > 1 ? ` ×${it.q}` : ''}</span><small>${it.kind === 'item' ? '' : it.kind}</small>${it.added ? `<button data-gdel="${it.i}" title="Remove">✕</button>` : ''}</label>`).join('') || '<div class="note">No equipment on this sheet.</div>'}</div>
<div class="hpRow addG"><input type="text" id="dnGearIn" maxlength="${ITEM_CHARS}" placeholder="Add an item, e.g. Shield" aria-label="Add an item"><button data-gadd="1">Add</button></div>
${warn.length ? `<div class="note" style="color:#ffb4a8">${warn.map(esc).join(' ')}</div>` : ''}${g.other ? `<div class="note" title="Bonuses your D&amp;D Beyond sheet counts in its AC that aren’t armour or a shield (a fighting style, a ring…). Counted while your armour is ${g.armour ? 'on' : 'off'}.">${g.other > 0 ? '+' : ''}${g.other} AC from features</div>` : ''}
${o.dicePic ? `<h4>Your dice</h4><div class="hpRow">${o.dicePic.preview || ''}<button data-pic="up">Upload a picture</button>${o.dicePic.has ? '<button data-pic="rm">Remove</button>' : ''}</div>` : ''}${o.theme ? `<h4>Theme colour</h4><div class="thRow" role="radiogroup" aria-label="Theme colour">${o.theme.swatches}</div>` : ''}`;
  }
  // what the character can do, and where each one is on the Action bar; then the sheet's own words
  function features() {
    const T = characterSlots(c);
    const WHERE = { a: ['Action tab', '#46c35f'], b: ['Bonus tab', '#f0913a'], r: ['Reaction tab', '#b67cf2'], t: ['Always on', '#b9b4a6'] };
    const seen = new Set();
    const cards = [];
    for (const k of ['a', 'b', 'r', 't'])
      for (const t of T[k] || []) {
        if ((k !== 't' && t.k !== 'abil' && t.k !== 'feat') || seen.has(t.n)) continue;
        seen.add(t.n);
        const [w, col] = WHERE[k];
        cards.push(`<div class="fc"><div class="fh"><b>${esc(t.n)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}<span class="where" style="color:${col};border-color:${col}">${w}</span></div>${t.m ? `<div class="fm">${markRules(esc(String(t.m).slice(0, 220)))}</div>` : ''}</div>`);
      }
    let h = `<h4 class="fth">What you can do<button type="button" class="ftAdd" data-ftadd="1" title="Add feats and traits" aria-label="Add feats and traits">+</button></h4>${cards.join('') || '<div class="note">No class features or traits found on this sheet.</div>'}`;
    if (c.def) h += `<div class="note">${markRules(esc(c.def))}</div>`;
    if (c.feats) h += `<details${ui.open.has('feats') ? ' open' : ''} data-d="feats"><summary>Features &amp; traits (the sheet’s words)</summary><div class="txt">${markRules(esc(c.feats))}</div></details>`;
    if (c.acts) h += `<details${ui.open.has('acts') ? ' open' : ''} data-d="acts"><summary>Actions</summary><div class="txt">${markRules(esc(c.acts))}</div></details>`;
    if (c.profs) h += `<details${ui.open.has('profs') ? ' open' : ''} data-d="profs"><summary>Proficiencies &amp; languages</summary><div class="txt">${esc(c.profs)}</div></details>`;
    return h;
  }
  const TABS = [['stats', 'Stats', 'M4 20V10M10 20V4M16 20v-7M22 20H2'], ['combat', 'Combat', 'M19 3l-9.5 9.5M19 3h2v2l-9.5 9.5M7 13l4 4M5.5 18.5l2-2'],
    ['spells', 'Spells', 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'], ['gear', 'Gear', 'M5 9h14l-1.5 11h-11zM9 9V6a3 3 0 0 1 6 0v3'],
    ['feat', 'Features', 'M12 3l2.6 5.5 6 .7-4.4 4 1.2 6L12 16.3 6.6 19.2l1.2-6-4.4-4 6-.7z'], ['cond', 'Conditions', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v5M12 16v.5']];
  function pane() {
    if (ui.tab === 'combat') return attacks() || '<div class="note">No attacks on this sheet.</div>';
    if (ui.tab === 'spells') return spells() || '<div class="note">No spells on this sheet.</div>';
    if (ui.tab === 'gear') return gear();
    if (ui.tab === 'feat') return features();
    if (ui.tab === 'cond') return conds() || '<div class="note">Conditions show here once this character has a token on the map.</div>';
    return abilities() + skills();
  }
  function draw() {
    now();
    const y = root.scrollTop;
    const typing = document.activeElement && document.activeElement.id === 'dnHpIn' && root.contains(document.activeElement);
    root.innerHTML = `<div class="dnSheet"><div class="pin">${hdr()}<div class="stabs" role="tablist">${TABS.map(([k, n, d]) => `<button type="button" role="tab" data-tab="${k}" class="${ui.tab === k ? 'cur' : ''}" aria-selected="${ui.tab === k}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg>${n}</button>`).join('')}</div></div>
<div class="pane">${pane()}</div></div>`;
    root.scrollTop = y;
    if (typing) { // keep the cursor in the HP box when the sheet is redrawn while typing
      const box = root.querySelector('#dnHpIn');
      if (box) box.focus();
    }
  }

  root.addEventListener('click', async (e) => {
    // the + on Features opens Add feats and traits (for this character: the DM acts as its token first)
    if (e.target.closest('[data-ftadd]')) {
      const tk = o.tok && o.tok();
      return void import('./action-bar.js').then(async (m) => {
        if (tk && o.who === 'dm') m.actAs(tk.id);
        (await m.barMore()).open('f');
      });
    }
    const tb = e.target.closest('[data-tab]');
    if (tb) {
      e.stopPropagation(); // the DM's Rules panel has data-tab buttons of its own: its click would swap the sheet out
      ui.tab = tb.dataset.tab;
      draw();
      root.scrollTop = 0;
      return;
    }
    const cb = e.target.closest('[data-cnd],[data-insp]');
    if (cb) {
      e.stopPropagation();
      if (cb.dataset.cnd && o.setCond) o.setCond(cb.dataset.cnd, false);
      if (cb.dataset.insp && o.insp) o.insp().toggle();
      setTimeout(draw, 60);
      return;
    }
    const t = e.target.closest('[data-r],[data-hp],[data-use],[data-adv],[data-slot],[data-cast],[data-open],[data-f],[data-ds],[data-eq],[data-gadd],[data-gdel],[data-pic]');
    if (!t || t.disabled) return;
    e.stopPropagation();
    const d = t.dataset;
    if (d.r) {
      if (d.r === 'crit') return roll({ k: 'dmg', i: +d.i, crit: true });
      if (d.r === 'atk' || d.r === 'dmg') return roll({ k: d.r, i: +d.i });
      if (d.r === 'hd') {
        // a bard's Song of Rest: its die goes on the first hit die since the last rest
        const tk = o.tok && o.tok();
        const song = !sh().sg && tk && (tk.wear || []).find((x) => /^song\.\d+$/.test(x));
        const req = rollRequest(c, { k: 'hd', d: +d.d });
        const r = await roll({ k: 'hd', d: +d.d }, song ? { dice: [...req.dice, +song.split('.')[1]], label: 'Hit Die + Song of Rest' } : {});
        if (r) {
          const s = { ...spendHitDie(c, st.sh, +d.d), ...(song ? { sg: 1 } : {}) };
          const least = CLS.read && CLS.read.hitDieMin ? CLS.read.hitDieMin(c) : 0;
          const die = r.res[0] + mod(c.ab.con); // (Song of Rest's comes on top)
          const got = Math.max(0, r.total + (r.mask ? 0 : Math.max(0, least - die)));
          if (got > Math.max(0, r.total)) o.note(`That hit die gives back at least ${least}: ${got} hit points.`);
          o.set({ hp: Math.min(st.hpMax, st.hp + got), sh: s });
        }
        return;
      }
      if (d.r === 'death') {
        const r = await roll({ k: 'death' });
        if (!r) return;
        if (r.mask) return void o.note('Death save rolled. The DM sees how it went.'); // secret; the DM table marks it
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
      const v = String(root.querySelector('#dnGearIn').value || '').trim().slice(0, ITEM_CHARS);
      if (v && (sh().gx || []).length >= MAX_GIFTS) return void o.note(`${MAX_GIFTS} items have been added already: take some off first.`);
      if (v) o.set({ sh: { ...sh(), gx: [...(sh().gx || []), v] } });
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
    if (d.th && o.theme) return o.theme.set(d.th);
    if (d.f === 'menu') return void ((ui.menu = !ui.menu), draw());
    if (d.f) ui.menu = false;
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
    if (e.target.matches('[data-cadd]') && e.target.value && o.setCond) {
      o.setCond(e.target.value, true);
      setTimeout(draw, 60);
      return;
    }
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
  // the conditions and inspiration live on the token: redraw when they change (not while a list is open)
  let csig = '';
  const watch = setInterval(() => {
    if (!root.isConnected) return clearInterval(watch);
    const t = o.tok && o.tok();
    const I2 = o.insp ? o.insp() : null;
    const sig = t ? (t.cond || []).join(',') + (t.exh || '') + '|' + JSON.stringify(t.cdu || {}) + '|' + (I2 ? +I2.has + '' + +I2.armed : '') + '|' + Math.floor((o.now ? o.now() : 0) / 6) : '';
    if (sig !== csig && !(document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-cadd]'))) {
      const first = !csig;
      csig = sig;
      if (!first) draw();
    }
  }, 700);
  return {
    update(nc, nst, colour) {
      own = nc;
      st = nst;
      if (colour) o.colour = colour;
      draw();
    },
    get character() {
      return own;
    },
  };
}
