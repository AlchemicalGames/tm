// What a creature can do on its turn, for the Action bar (locked design: tm1/mockups/hud-1.0-mockup.html). Pure
// functions: the slots a character or an SRD monster has, sorted into the Action, Bonus action and Reaction tabs; class
// counters (ki, rage…); Extra Attack; distances; advantage and disadvantage from conditions; monster
// attacks; spell areas from the SRD spell text. D&D 5E 2014, SRD 5.1. Rules help, never enforce: nothing here blocks
// anything, the callers only show it.
import { heldOf } from './thrown.js';
import { feetApart } from './space/way.js';
import { mod, parseDamage } from './character.js';
import { sheetFeatures, norm, whenOf, featureIcon } from './features.js';
import { spellInfo, detailRows, areaOf as areaOfText, presetOf, dmgSay } from './targeting.js';
import { CLS } from './blocks/cls.js';
import { fxAgainst, notUnseen, registerFx } from './blocks/fx.js';
import { characterHas } from './combat/features.js';
import { exhaustionOf } from './condition-rules.js';
import { barAction } from './blocks/act-read.js';
import ACTIONS_FILE from './slots/actions.slots.json' with { type: 'json' };
import { iconsFor } from './attack-icon.js';

/** Slot kinds and the colour of their icon: attacks red, spells blue, class abilities orange, interactions green,
 *  combat moves yellow. */
export const KINDS = {
  atk: { n: 'Attack', c: '#ef5a50' },
  spell: { n: 'Spell', c: '#5aa9ff' },
  abil: { n: 'Ability', c: '#f39a3d' },
  int: { n: 'Interaction', c: '#5cc970' },
  mech: { n: 'Combat move', c: '#e6c84a' },
  trait: { n: 'Trait', c: '#d8d2c2' },
  feat: { n: 'Feat', c: '#b78cf2' },
  item: { n: 'Item', c: '#3cc4b4' },
};
export const TABS = ['a', 'b', 'r', 't'];
export const TAB_NAMES = { a: 'Action', b: 'Bonus action', r: 'Reaction', t: 'Traits' };

// The standard actions everyone has (2014 PHB chapter 9 / SRD "Actions in Combat"). They are slots in
// slots/actions.slots.json, which comes with the bar (tm1.12.0-plan.md Q2); a book slot with the same id replaces one
// at the table. `chk` rolls a check at once. Their lasting effects (Dodge, Help) are registered for blocks/fx.js here.
export const ACTION_SLOTS = ACTIONS_FILE.slots;
registerFx(ACTION_SLOTS);
/** An action everyone has, as the bar's slot ('dash', 'shove-b', 'unarmed'…), or null. */
export function actionSlot(id) {
  const s = ACTION_SLOTS.find((x) => x.id === 'action.' + id);
  if (!s) return null;
  const t = barAction(s);
  delete t.tab;
  return t;
}
const onBar = (when) => ACTION_SLOTS.filter((s) => s.when === when && !s.bar).map((s) => actionSlot(s.id.slice(7)));
/** Whether the opportunity attack is offered: its slot (the DM's book slot with its id wins) waits for "leaves reach". */
export const oaTrigger = (set) => {
  const s = (set && set.get('action.opportunity')) || ACTION_SLOTS.find((x) => x.id === 'action.opportunity');
  return !!s && [...(s.always || []), ...(s.hit || [])].some((b) => b && b.b === 'trigger' && b.on === 'leaves reach');
};
export const STANDARD = [...onBar('action').filter((t) => t.id !== 'unarmed'), ...onBar('free')]; // the free ones last: they don't use the action
export const OPPORTUNITY = actionSlot('opportunity');
export const READIED = actionSlot('readied');
const LIGHT = /\b(dagger|shortsword|short sword|handaxe|scimitar|light hammer|sickle|club)\b|\blight\b/i;

/** Attacks one Attack action makes (Extra Attack, 2014). Each class by its own level (multiclass). From
 *  the class slots (Extra Attack, Thirsting Blade), once they've loaded. */
export const attacksPerAction = (c) => (CLS.read ? CLS.read.attacks(c) : 1);

/**
 * Counters shown in the Resources column: [{ id, n, max, per: 'short' | 'long', kind: 'g' (gold counter) | 'rd' (red
 * limited use), dice: [sides] (superiority dice), die }]. From every class by its own level (multiclass), then
 * what the sheet itself says (its numbers win; counters only the sheet knows are added). The class counters
 * come from the class slots' resource blocks (rules/class-read.js).
 */
export function resourcesOf(c) {
  const out = new Map();
  const put = (r) => out.set(r.id, { kind: 'g', dice: [], ...r });
  if (CLS.read) for (const r of CLS.read.pools(c)) put(r);
  // spells a feat lets them cast once a day without a slot ("1/LR" in the spell's notes)
  for (const [i, sp] of ((c && c.spells) || []).entries()) if (/\b1\s*\/\s*LR\b/i.test(sp.notes || '')) put({ id: 'fr' + i, n: sp.n.replace(/^zzz_\s*/i, ''), max: 1, per: 'long', kind: 'rd', free: 1 });
  for (const r of sheetOf(c).res) {
    const was = out.get(r.id);
    out.set(r.id, { ...(was || {}), ...r, n: was ? was.n : r.n, kind: was ? was.kind : r.kind, dice: r.dice.length ? r.dice : (was && was.dice) || [] });
  }
  return [...out.values()].map((r) => ({ ...r, max: Math.min(100, r.max), die: r.dice && r.dice.length ? r.dice[0] : 0 }));
}
/** The superiority die to roll next (the bigger ones go first), from how many are spent: sides or 0. */
export function supDie(c, used) {
  const r = resourcesOf(c).find((x) => x.id === 'sup');
  if (!r || !r.dice.length) return 0;
  const left = r.dice.slice().sort((a, b) => b - a).slice(used || 0);
  return left[0] || r.dice[r.dice.length - 1];
}
/** Maneuver save DC: 8 + proficiency + Strength or Dexterity (the higher). Maneuvers are book slots. */
export const maneuverDC = (c) => 8 + ((c && c.prof) || 2) + Math.max(mod((c && c.ab && c.ab.str) || 10), mod((c && c.ab && c.ab.dex) || 10));

// the sheet, read once per character text (the bar asks many times a second)
let sheetMemo = { key: '', v: null };
function sheetOf(c) {
  const key = c ? (c.feats || '') + '\u0000' + (c.acts || '') : '';
  if (sheetMemo.key !== key) sheetMemo = { key, v: c ? sheetFeatures(c) : { res: [], acts: [], traits: [], feats: [] } };
  return sheetMemo.v;
}
export { sheetOf as readSheet };

/** "Range (80/320)" or "80/320 ft." in a weapon's notes or a monster's attack → { rng, lng }; melee → reach. */
export function rangeOf(text) {
  const t = String(text || '');
  const r = /(?:range\s*\(?\s*)?(\d+)\s*\/\s*(\d+)/i.exec(t);
  // A monster's "Melee or Ranged Weapon Attack" is melee within reach and thrown beyond, like a javelin
  if (r && /range|ranged|thrown|ammunition|\//i.test(t)) return { rng: +r[1], lng: +r[2], ranged: !/melee or ranged/i.test(t) && (!/melee/i.test(t) || /ranged/i.test(t)) };
  const one = /ranged[^.]*?range\s*(\d+)\s*f(?:ee)?t/i.exec(t); // "Ranged Spell Attack: … range 150 ft."
  if (one) return { rng: +one[1], lng: 0, ranged: true };
  const reach = /reach\s*(\d+)/i.exec(t);
  return { rng: reach ? +reach[1] : /\breach\b/i.test(t) ? 10 : 5, lng: 0, ranged: false };
}

/** A spell's area from its SRD text (rules/targeting.js, which also reads walls and "within N feet of a point"). */
export const areaOf = areaOfText;
// a weapon from a character's sheet
function weaponSlot(w, i, c) {
  const r = rangeOf(w.notes + ' ' + w.n);
  const ranged = r.ranged && (!/thrown/i.test(w.notes) || /\b(dart|net)s?\b/i.test(w.n)); // a hand axe is melee until it is thrown; a dart is only ever thrown
  const d = parseDamage(w.dmg);
  return {
    id: 'w' + i, ...iconsFor(w.n, ranged), k: 'atk', n: w.n,
    m: `${ranged ? 'Ranged' : 'Melee'} weapon attack · ${r.lng ? `${r.rng} ft (${r.lng} ft at disadvantage)` : `reach ${r.rng} ft`}${w.notes ? ' · ' + w.notes : ''}`,
    r: [['To hit', w.hit === null ? '—' : (w.hit >= 0 ? '+' : '') + w.hit], ['Damage', w.dmg || '—']],
    f: attacksPerAction(c) > 1 ? `Extra Attack: ${attacksPerAction(c)} attacks per Action` : '',
    aim: 'foe', rng: r.rng, lng: r.lng, ranged, hit: w.hit, dmg: w.dmg, w: i, atk: 1, light: LIGHT.test(w.n + ' ' + w.notes), dice: d.dice,
  };
}
const walksSummon = (s) => ['always', 'fail', 'hit'].some((k) => (s[k] || []).some((b) => b && b.b === 'summon'));
const tabOfTime = (time) => {
  const t = String(time || '').toLowerCase();
  if (/^[fh]$/.test(t)) return 'a'; // a book feature's letters: F free, H on a hit (P, M: not on the bar)
  if (/bonus|\bba\b|^1ba$|^b$/.test(t)) return 'b';
  if (/reaction|^1r$|\br\b/.test(t)) return 'r';
  if (/action|^1a$|\ba\b/.test(t)) return 'a';
  return '';
};
/**
 * A spell on a character's sheet as a slot. Its targeting details come from
 * rules/targeting.js spellInfo() — the private rules data (`opts.rules`: name → row), the table's spell-area presets
 * (`opts.presets`) and the SRD text — and the slot carries them all (`info`), so the hover card shows them and a click
 * does what they say.
 */
export function spellSlot(s, srd, c, opts = {}) {
  const row0 = opts.rules ? opts.rules.get(String(s.n || '').toLowerCase()) || null : null;
  // A row made from a book slot carries the slot (blocks/row.js rowOf); for an SRD spell it is the DM's edit
  const own = (row0 && row0.slot) || null;
  const row = own && srd ? null : row0;
  const info = spellInfo(s, srd, row, opts.presets || [], c);
  const preset = !!presetOf(s.n, opts.presets || []);
  // The spell's slot (src/rules/slots/main.slots.json) holds its rules; an edited value there wins
  const aslot = opts.aslots && opts.aslots.spell && srd ? opts.aslots.spell(info, s.n, (!!row && !own) || preset) : null;
  if (own && opts.aslots && opts.aslots.apply) opts.aslots.apply(info, own, preset);
  // 1 minute, 10 minutes… — not a combat slot, unless the table works it out (Prayer of Healing)
  const summons = walksSummon(own || aslot || {}) && (own || /minute/i.test(info.time));
  // how many it raises at each slot level (Animate Dead: 1 at 3rd, 3 at 4th), not how many it is cast on
  const makes = ((own || aslot || {}).always || []).find((b) => b && b.b === 'summon' && /@/.test(String(b.n)));
  if (makes) Object.assign(info, { makes: makes.n, multi: null });
  const works = info.heal || info.temp || summons || info.back || ((info.buff || info.marks) && info.aim === 'ally'); // wards and glyphs work later, not on the cast
  const tab = tabOfTime(info.time) || (/\b(minute|hour)/i.test(info.time) && works ? 'a' : '');
  if (!tab) return null;
  const sc = c && c.sc;
  const area = info.area;
  const dmgText = info.dmg ? dmgSay({ ...info.dmg, n: 0 }) + ' damage' : '';
  return {
    id: 's:' + s.n, ic: (own || aslot || 0).icon, i: area ? 'burst' : info.heal ? 'heal' : info.atk ? 'bolt' : 'spell', k: 'spell', n: s.n, lv: s.lvl || 0, tab,
    m: `${s.lvl ? ordinal(s.lvl) + '-level spell' : 'Cantrip'} · ${info.range || '—'}${info.conc ? ' · concentration' : ''}${info.book && info.book !== 'SRD' ? ' · ' + info.book : ''}`,
    r: [
      ...(info.atk && info.atk !== 'w' ? [['Spell attack', sc ? (sc.atk >= 0 ? '+' : '') + sc.atk : '—']] : []),
      ...detailRows(info),
    ],
    f: srd ? String(srd.text || '').slice(0, 220) + (String(srd.text || '').length > 220 ? '…' : '') : info.does,
    aim: info.aim, rng: info.rng || 5, area, save: info.save, spellAtk: info.atk && info.atk !== 'w' ? 1 : 0, conc: info.conc,
    cost: s.lvl ? { slot: s.lvl } : null, heal: info.heal ? [info.heal.dice[0] || 0, sc && c.ab ? mod(c.ab[(sc.ab || 'wis').toLowerCase()] || 10) : 0, info.heal.dice.length] : null,
    dmgText, info, ...(/\bV\b/.test(String((srd && srd.comp) || (own && own.components) || (aslot && aslot.components) || '')) ? { verbal: 1 } : {}), school: String((srd && srd.school) || (own && own.school) || '').toLowerCase(), multi: info.multi, buff: info.buff, cond: info.cond,
    mark: info.buff === 'marked' || info.buff === 'hexed' || info.buff === 'blessed' ? info.buff : '',
    nomech: !summons && !info.atk && !info.save && !info.dmg && !info.heal && !info.temp && !info.cond && !info.buff && !info.marks && !info.pick && !info.tele && !info.ends && !info.back && !info.under && !info.counters && !area && !info.conc ? 'dm' : '',
    ...(own && own.anim ? { anim: own.anim } : aslot && aslot.anim ? { anim: aslot.anim } : {}),
  };
}
const ordinal = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

/**
 * Every slot a player character has: { a: [...], b: [...], r: [...], t: [...traits] } in the order they show. `srdSpells`
 * is the SRD spell list (or [] while it loads). What the character's own sheet says comes in too (features,
 * feats, maneuvers: `fromSheet` slots, whose hover card shows the player's own words), Shove is a bonus action for
 * everyone (the table's rule), and the Traits tab lists what is always on.
 */
export function characterSlots(c, srdSpells = [], opts = {}) {
  const T = { a: [], b: [], r: [], t: [] };
  const SHOVE_B = actionSlot('shove-b'); // The DM's table rule (from the actions file)
  if (!c) {
    for (const s of STANDARD) T.a.push(s);
    T.b.push(SHOVE_B);
    T.r.push(OPPORTUNITY, READIED);
    return T;
  }
  const sheet = sheetOf(c);
  const act = new Map(sheet.acts.map((a) => [norm(a.n), a]));
  const done = new Set(); // (the sheet's reading is shared between calls: never mark it)
  // the sheet's attack rows (the same row twice counts once); a row named like one of the sheet's bonus actions or
  // reactions ("Flurry of Blows", "Deflect Missiles Attack") goes in that tab, with that feature's cost
  const rows = [];
  for (const [i, w] of (c.atk || []).entries()) if (!rows.some(([, x]) => x.n === w.n && x.hit === w.hit && x.dmg === w.dmg)) rows.push([i, w]);
  const weapons = [];
  const moved = { b: [], r: [] };
  // D&D Beyond lists attack cantrips (Fire Bolt, Eldritch Blast…) in the attacks table: a row named like
  // one of the character's spells, or an SRD or book spell, is that spell's slot (spell icon, spell attack), never a weapon
  const spellNames = new Map((srdSpells || []).map((x) => [norm(x.n), x]));
  const ownSpells = new Set((c.spells || []).map((x) => norm(x.n.replace(/^zzz_\s*/i, ''))));
  const rowSpells = [];
  for (const [i, w] of rows) {
    const sp = !/^unarmed strike/i.test(w.n) && (ownSpells.has(norm(w.n)) || spellNames.has(norm(w.n)));
    if (sp) {
      if (!ownSpells.has(norm(w.n))) rowSpells.push({ n: spellNames.get(norm(w.n)).n, lvl: spellNames.get(norm(w.n)).lvl || 0, src: 'attacks' });
      continue;
    }
    const aslot = weaponSlot(w, i, c);
    if (opts.aslots && opts.aslots.arm) opts.aslots.arm(aslot); // its SRD weapon's properties (weapons.slots.json)
    const a = act.get(norm(w.n));
    if (a && (a.tab === 'b' || a.tab === 'r') && !/^unarmed strike/i.test(w.n)) {
      moved[a.tab].push({ ...aslot, cost: a.cost, pdf: a.txt, fromSheet: 1, atk: 0 });
      done.add(a);
    } else weapons.push(aslot);
  }
  const known = new Set();
  const push = (tab, t) => {
    const k = norm(t.n);
    if (known.has(tab + k)) return;
    known.add(tab + k);
    T[tab].push(t);
  };
  // A feature's choice before the attack (Great Weapon Master on heavy melee weapons, Sharpshooter on ranged)
  const togs = CLS.read && CLS.read.toggles ? CLS.read.toggles(c) : [];
  for (const w of weapons) for (const g of togs) {
    const fits = g.what === 'ranged' ? !!w.ranged : g.what === 'heavy' ? !w.ranged && /heavy/i.test((w.props || '') + ' ' + (w.m || '')) : true;
    if (fits && !(w.tog || []).some((x) => x.label === g.label)) w.tog = [...(w.tog || []), g];
  }
  for (const w of weapons) push('a', w);
  // Everyone has an unarmed strike (actions.slots.json): proficiency + STR to hit, 1 + STR bludgeoning.
  // A monk's is the Martial Arts die + the better of STR and DEX
  let ownUnarmed = null;
  if (!rows.some(([, w]) => /^unarmed strike/i.test(w.n))) {
    const u = actionSlot('unarmed');
    const md = CLS.read ? CLS.read.martialDie(c) : 0;
    const m = md ? Math.max(mod((c.ab && c.ab.str) || 10), mod((c.ab && c.ab.dex) || 10)) : mod((c.ab && c.ab.str) || 10);
    const hit = (c.prof || 2) + m;
    const dmg = md ? `1d${md}${m ? (m > 0 ? '+' : '') + m : ''} bludgeoning` : `${Math.max(1, 1 + m)} bludgeoning`;
    ownUnarmed = { ...u, i: 'fist', hit, dmg, r: [['To hit', (hit >= 0 ? '+' : '') + hit], ['Damage', dmg]], atk: 1, dice: md ? [md] : [], ranged: false, unarmedStrike: 1, ...(m > mod((c.ab && c.ab.str) || 10) ? { ab: 'dex' } : {}) };
    push('a', ownUnarmed);
  }
  const byName = new Map(srdSpells.map((s) => [s.n.toLowerCase(), s]));
  const spells = [...(c.spells || []), ...rowSpells].map((s, i) => {
    const name = s.n.replace(/^zzz_\s*/i, '').trim(); // D&D Beyond lists some swapped spells with a "zzz_" in front
    const t = spellSlot({ ...s, n: name }, byName.get(name.toLowerCase()), c, opts);
    // a spell a feat lets them cast once without a slot ("1/LR" in its notes: Shadow Touched…)
    if (t && /\b1\s*\/\s*LR\b/i.test(s.notes || '')) t.alt = { ['fr' + i]: 1 };
    return t;
  }).filter(Boolean);
  const rowNames = new Set(weapons.concat(moved.b, moved.r).map((w) => norm(w.n)));
  for (const s of spells) if (!rowNames.has(norm(s.n))) push(s.tab, s); // a cantrip with its own attack row (Fire Bolt) shows once
  const ct = CLS.read ? CLS.read.bar(c) : { a: [], b: [], r: [] }; // the class slots (rules/class-read.js)
  // a built-in class slot the sheet also names keeps its rules, and shows the player's words
  const fromPdf = (t) => {
    const a = act.get(norm(t.n)) || (t.aka || []).map((n) => act.get(norm(n))).find(Boolean); // or another name a sheet uses
    if (!a) return t;
    done.add(a);
    return { ...t, pdf: a.txt, cost: t.cost || (a.use ? { [a.use]: 1 } : null), fromSheet: 1 };
  };
  const unarmed = rows.map(([, w]) => w).filter((w) => /^unarmed strike/i.test(w.n)).sort((x, y) => (y.hit || 0) - (x.hit || 0))[0] || (ownUnarmed && ownUnarmed.dice.length ? ownUnarmed : null);
  // A class slot that attacks with a melee weapon (Frenzy, Retaliation, Giant Killer) uses the first one carried
  const melee = weapons.find((w) => !w.ranged);
  // (or the first of the weapons it names), with dice of its own when it has them (a polearm's butt end)
  const armed = (t) => {
    if (!t.wpn) return t;
    const of = String(t.wpnOf || '').toLowerCase().split(/\s*,\s*/).filter(Boolean);
    const w = weapons.find((x) => of.some((n) => x.n.toLowerCase().includes(n))) || (t.wpn === 'ranged' ? weapons.find((x) => x.ranged) : melee);
    if (!w) return t;
    const out = { ...w, ...t, k: 'atk', atk: 0, i: t.i };
    if (!t.wpnDmg) return out;
    const d = parseDamage(t.wpnDmg.dice);
    const plus = parseDamage(w.dmg).bonus;
    const dmg = `${t.wpnDmg.dice}${plus ? (plus > 0 ? '+' : '') + plus : ''} ${t.wpnDmg.type}`.trim();
    return { ...out, dice: d.dice, dmg, tog: null, r: [w.r[0], ['Damage', dmg]] };
  };
  for (const t of ct.a) push('a', fromPdf(armed(t)));
  // what only the sheet knows: maneuvers, features, feats' actions
  const extra = { a: [], b: [], r: [] };
  for (const a of sheet.acts) {
    if (done.has(a) || !extra[a.tab]) continue;
    if (/^unarmed strike/i.test(a.n) && ct.b.some((t) => t.id === 'martial')) continue; // the monk's Martial Arts slot is it
    if (passive(a, opts)) { // always on (Hunter's Prey): the Traits, not a bar slot
      T.t.push({ id: 't:' + norm(a.n), i: 'book', k: 'trait', n: a.n, sub: a.parent ? norm(a.parent) : '', m: '', pdf: a.txt, fromSheet: 1 });
      continue;
    }
    extra[a.tab].push(sheetSlot(a, c, opts));
  }
  for (const t of extra.a) push('a', t);
  T.a.push(...STANDARD.map((s) => ({ ...s, bon: s.chk ? (c.sk && c.sk[s.chk]) || 0 : undefined })));
  // two-weapon fighting: a bonus-action attack with the other light weapon
  const light = weapons.filter((w) => w.light && !w.ranged);
  if (light.length >= 2 || (light.length === 1 && (heldOf(c, opts.sh, light[0].n) > 1 || /\b2\b|two|pair|\(x2\)/i.test((c.atk[light[0].w] || {}).n || '')))) {
    const w = light[light.length > 1 ? 1 : 0];
    const d = parseDamage(w.dmg);
    // Only the ability modifier comes off (a magic weapon's +1 stays); none with the Two-Weapon Fighting style
    const ab = (k) => mod((c.ab && c.ab[k]) || 10);
    const offAb = characterHas(c, 'two-weapon-fighting') ? 0 : Math.max(0, /finesse/i.test(((c.atk[w.w] || {}).notes || '') + ' ' + (w.props || '')) ? Math.max(ab('str'), ab('dex')) : ab('str'));
    T.b.unshift({ ...w, id: 'offhand', offAb, n: 'Off-hand ' + w.n, m: actionSlot('offhand').m, atk: 0, offhand: 1, // its words from actions.slots.json
      r: [['To hit', w.r[0][1]], ['Damage', d.dice.length ? d.dice.map((x) => 'd' + x).join('+').replace(/^d/, '1d') + (d.type ? ' ' + d.type : '') : w.dmg]] });
  }
  for (const t of moved.b) push('b', t);
  for (const t of ct.b) {
    const m = (t.id === 'martial' || t.flurry) && unarmed ? { ...t, ...(unarmed.ab ? { ab: unarmed.ab } : {}), hit: unarmed.hit, dmg: unarmed.dmg, r: [['To hit', (unarmed.hit >= 0 ? '+' : '') + unarmed.hit], ['Damage', unarmed.dmg]] } : t;
    push('b', fromPdf(armed(m)));
  }
  for (const t of extra.b) push('b', t);
  // Shove: a bonus action for everyone (the DM's table rule)
  push('b', { ...SHOVE_B, bon: (c.sk && c.sk.athletics) || 0 });
  push('r', OPPORTUNITY);
  for (const t of moved.r) push('r', t);
  for (const t of ct.r) push('r', fromPdf(armed(t)));
  for (const t of extra.r) push('r', t);
  push('r', READIED);
  // the Traits tab: what is always on (their own words on hover), and the maneuver DC
  for (const t of sheet.traits) T.t.push({ id: 't:' + norm(t.n), i: traitIcon(t), k: 'trait', n: t.n, sub: t.sub, m: '', pdf: t.txt, fromSheet: 1 });
  if (resourcesOf(c).some((r) => r.id === 'sup')) T.t.push({ id: 't:mdc', i: 'eye', k: 'trait', n: `Maneuver DC ${maneuverDC(c)}`, sub: 'battle master', m: '8 + proficiency + Strength or Dexterity: what targets save against (in play only the DM sees it).' });
  return T;
}
// A sheet feature with no action, bonus action or reaction, no cost, no uses and no save: nothing to click
// (a book row whose slot is an action keeps it on the bar)
function passive(a, opts) {
  if (a.tab !== 'a' || a.cost || a.use || a.save || a.free || a.onHit || whenOf(a.txt).tab) return false;
  const row = opts.rules ? opts.rules.get(String(a.n || '').toLowerCase()) || opts.rules.get(norm(a.n)) : null;
  return !(row && row.slot && /^(action|bonus|reaction)$/.test(row.slot.when || ''));
}
const traitIcon = (t) => featureIcon(t.n) || (/sentinel|defen|armou?r|shield/i.test(t.n) ? 'sent' : /sight|vision|eye/i.test(t.n) ? 'eye' : /style|weapon|warrior|attack/i.test(t.n) ? 'sword' : t.sub === 'feat' ? 'star' : 'book');

// a slot for something the sheet names that the app doesn't know by name (maneuvers are book slots)
function sheetSlot(a, c, opts = {}) {
  // What the rules data from the DM's books says about it (our own words), when the sheet names it
  const row = opts.rules ? opts.rules.get(String(a.n || '').toLowerCase()) || opts.rules.get(norm(a.n)) || null : null;
  const ab = (k) => mod((c.ab && c.ab[k]) || 10);
  const t = {
    id: 'x:' + a.id, i: a.i || featureIcon(a.n) || 'star', k: 'abil', n: a.n, m: '', pdf: a.txt, fromSheet: 1, cost: a.cost || (a.use ? { [a.use]: 1 } : null),
    r: [...(a.cost && a.cost.sup ? [['Costs', '1 superiority die']] : []), ...(a.die && !a.cost ? [['Rolls', 'd' + a.die]] : [])], ann: 1,
  };
  if (a.free) t.free = 1;
  // A book slot that is a recipe on a class slot (Divine Strike for a Tempest cleric) acts as that slot, with
  // the book's words
  const base = row && row.slot && row.slot.base && CLS.read ? CLS.read.recipe(row.slot.base, c) : null;
  if (base) return { ...base, id: 'x:' + a.id, n: a.n, m: row.does || base.m, pdf: a.txt, fromSheet: 1, r: [['From', String(row.book || '')]] };
  if (row) {
    if (row.slot) Object.assign(t, { ic: row.slot.icon, k: row.slot.kind === 'feat' ? 'feat' : 'abil' });
    t.m = row.does || t.m;
    t.r.push(...[['Target', String(row.target || '—')], ...(row.roll && row.roll !== '-' ? [['Roll', String(row.roll).replace('save:', '') + (/^save/.test(row.roll) ? ' save' : '')]] : []), ['From', String(row.book || '')]]);
    if (!a.save && /^save:/.test(row.roll || '')) t.save = row.roll.slice(5, 8).toLowerCase();
    if (!a.rng && (row.target === 'one' || /^allies|^ally/.test(row.target || ''))) Object.assign(t, { aim: /^ally|^allies/.test(row.target) ? 'ally' : 'foe', rng: 30 });
    if (row.slot && opts.aslots && opts.aslots.feat) opts.aslots.feat(row.slot, c, t); // rules/slots.js, with the slot files
  }
  // a save in the sheet's words: the DC comes from the sheet (Stunning Strike's "DC 13") and goes to the DM, hidden
  if (a.save) Object.assign(t, { save: a.save.a, dc: a.save.dc });
  if (a.rng) Object.assign(t, { aim: 'foe', rng: a.rng });
  if (a.onHit) Object.assign(t, { aim: 'foe', rng: 5 });
  if (/stunned/i.test(a.txt)) t.cond = 'stunned';
  // a heal it rolls ("regain 1d10 + 3 HP")
  const heal = /regain\s+(\d*)d(\d+)\s*\+?\s*(\d+)?/i.exec(a.txt);
  if (heal) t.heal = [+heal[2], +(heal[3] || 0), +(heal[1] || 1)];
  void ab;
  return t;
}

// Monsters' slots are rules/monsters.js (areas, second damage types, recharge, legendary, spellcasting).

/** Feet between two tokens on the grid (space/way.js), 5 when they touch. */
export const feetBetween = feetApart;

const has = (t, c) => !!(t && Array.isArray(t.cond) && t.cond.includes(c));
/** Advantage (1), disadvantage (-1) or neither from every reason there is, and the reasons to show: any of each cancel out. */
export function edgeOf(plus, minus) {
  const adv = plus.length && !minus.length ? 1 : minus.length && !plus.length ? -1 : 0;
  return { adv, why: adv === 1 ? plus : adv === -1 ? minus : plus.length ? [...plus, ...minus] : [] };
}
/**
 * Advantage or disadvantage on an attack from the 2014 conditions and range: { adv: 1 | -1 | 0, why: [...], crit, plus,
 * minus } (plus, minus: every reason for each).
 * `ft` is the distance, `slot` the attack (ranged, rng, lng).
 */
export function attackMods(attacker, target, aslot, ft) {
  const plus = [];
  const minus = [];
  const unseen = !notUnseen(target);
  if (has(attacker, 'invisible') && unseen) plus.push('you are invisible');
  if (attacker && attacker.pack) plus.push('Pack Tactics');
  if (attacker && attacker.frenzy && !(aslot && aslot.ranged)) plus.push('Blood Frenzy');
  if (attacker && attacker.ambush) plus.push('Assassinate');
  if (attacker && attacker.sun) minus.push('Sunlight Sensitivity');
  if (attacker && attacker.warded && has(target, 'warded')) minus.push('Protection from Evil and Good');
  if (has(attacker, 'poisoned')) minus.push('you are poisoned');
  if (has(attacker, 'blinded')) minus.push('you are blinded');
  if (has(attacker, 'prone')) minus.push('you are prone');
  if (has(attacker, 'restrained')) minus.push('you are restrained');
  if (has(attacker, 'frightened')) minus.push('you are frightened');
  if (has(target, 'invisible')) minus.push('target invisible');
  if (exhaustionOf(attacker) >= 3) minus.push('you are exhausted');
  const fa = fxAgainst(target, aslot); // Dodge and other lasting effects (blocks/fx.js)
  plus.push(...fa.adv);
  minus.push(...fa.dis);
  if (has(attacker, 'hidden') && unseen) plus.push('you are hidden'); // unseen attacker
  if (has(target, 'hidden')) minus.push('target hidden');
  if (has(target, 'blinded')) plus.push('target blinded');
  if (has(target, 'restrained')) plus.push('target restrained');
  for (const c of ['paralyzed', 'stunned', 'unconscious', 'petrified']) if (has(target, c)) plus.push('target ' + c);
  if (has(target, 'prone')) (ft <= 5 ? plus : minus).push(ft <= 5 ? 'target prone' : 'target prone (ranged)');
  const steady = (attacker && attacker.steady) || {}; // what a feat makes nothing of
  if (aslot && aslot.lng && ft > aslot.rng && ft <= aslot.lng && !(steady.long && aslot.k !== 'spell')) minus.push('long range');
  if (aslot && aslot.close && !aslot.ranged && ft <= aslot.close) minus.push(`target within ${aslot.close} ft`); // a lance
  if (aslot && aslot.ranged && attacker && attacker.near && !steady.close) minus.push('enemy within 5 ft');
  const crit = ft <= 5 && (has(target, 'paralyzed') || has(target, 'unconscious'));
  return { ...edgeOf(plus, minus), crit, plus, minus };
}


/** Whether a slot can be paid for now (spell slots, class counters), and the reason when it can't. */
export function canPay(aslot, { slots = [], res = {}, max: max0 = {} } = {}) {
  const cost = aslot && aslot.cost;
  if (!cost) return { ok: true };
  const max = aslot.uses ? { ...max0, [aslot.uses.id]: aslot.uses.max } : max0; // a feature's own uses
  if (cost.slot) {
    const free = slots.filter((s) => s.lvl >= cost.slot && s.used < s.n);
    return free.length ? { ok: true, lvl: free[0].lvl, pact: !!free[0].pact } : { ok: false, why: `No ${ordinal(cost.slot)}-level slots left` };
  }
  for (const k in cost) {
    if (!(k in max)) return { ok: false, why: 'Not available' };
    const ms = /^ms(\d)$/.exec(k); // a monster's spent spell level, with a higher slot free
    if (ms && (res[k] || 0) + cost[k] > max[k] && [6, 7, 8, 9, 2, 3, 4, 5].some((L) => L > +ms[1] && (max['ms' + L] || 0) > (res['ms' + L] || 0))) continue;
    if ((res[k] || 0) + cost[k] > max[k]) return { ok: false, why: `Not enough ${k === 'ki' ? 'ki' : 'uses'} left` };
  }
  return { ok: true };
}

/** Durations the DM can pick for a condition, in seconds (6 s = 1 turn); 0 = until removed. */
export const DURATIONS = [[0, 'Until removed'], [6, '1 turn'], [60, '1 minute'], [600, '10 minutes'], [3600, '1 hour'], [28800, '8 hours']];
