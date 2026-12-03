// TM1.0.1: reading a character's Features & Traits and Actions text (as D&D Beyond prints it in its PDF) into named
// features, so the Action bar can offer what the character really has, not just the SRD class features it knows by
// name. Two layers (tm1/tm1.0.1-build-plan.md B2):
//  1. a generic reader that works for anything: how often ("2 / Long Rest", "Ki Points: 5 / Short Rest"), when ("as a
//     reaction", "1 Bonus Action"), what it costs ("spend 1 ki point", "expend one superiority die") and what it rolls;
//  2. a small built-in list of common non-SRD things (Battle Master maneuvers, common feats): names and mechanics only,
//     in our own short words, saying *when* the app offers them. The words a player sees on hover are their own PDF's.
// No rules text from outside the SRD is kept here. Pure functions.

/** A name made comparable: "Commander’s Strike" = "commanders strike". */
export const norm = (s) => String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * D&D Beyond splits long text over several form boxes, cutting anywhere (mid-word, mid-line). Join the boxes back:
 * a cut in the middle of a sentence gets a space; a cut before a "* Feature", "| use" or "=== HEADING" line a new line.
 */
export function joinBoxes(parts) {
  let out = '';
  for (const raw of parts) {
    const p = String(raw || '').replace(/^None$/, '');
    if (!p) continue;
    const lastLine = out.slice(out.lastIndexOf('\n') + 1);
    const firstLine = p.replace(/^\s*\n/, '').split('\n')[0].trim();
    // a new line: the box ended on a heading ("* Slow Fall • PHB 78"), or the next one starts with one, or with a short
    // name line after a finished sentence ("…on your turn." | "Step of the Wind")
    const newLine = /\n\s*$/.test(out) || /^\s*\n/.test(p) || /^\s*(\||\*|===)/.test(p) || /^\s*(\*|\||===)/.test(lastLine) ||
      (/[.!?:]\s*$/.test(out) && firstLine.length <= 60 && !/[.,;:]$/.test(firstLine) && /\n/.test(p) && /^[A-Z]/.test(firstLine));
    if (!out) out = p;
    else if (newLine) out += (/\n\s*$/.test(out) ? '' : '\n') + p;
    else out += (/\s$/.test(out) || /^\s/.test(p) ? '' : ' ') + p;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const TAB = { 'action': 'a', '1 action': 'a', 'bonus action': 'b', '1 bonus action': 'b', 'reaction': 'r', '1 reaction': 'r' };
// "| 1 / Short Rest • 1 Bonus Action", "| Ki Points: 5 / Short Rest • Special", "| Maneuvers: Riposte: 1 Reaction", "| 1 Reaction", "| Special"
const USE = /^\|\s*(?:(.+?):\s*)?(?:(\d+)\s*\/\s*(Short|Long)\s+Rest)?\s*(?:•\s*)?(1 Action|1 Bonus Action|1 Reaction|Special)?\s*$/i;
// "| Superior Technique • TCoE 41", "| Riposte • PHB", "| Charisma •"
const SUB = /^\|\s*([^•|]+?)\s*•\s*([A-Za-z]{2,6}(?:\s*\d+)?)?\s*$/;
const BOILER = /^(hit points|proficiencies|ability score (improvement|increase)|languages|skills|feat|additional .* spells|spellcasting|pact magic|expanded spell list|psionic spells|eldritch invocations|pact boon|maneuvers|metamagic|size|speed|creature type|age|alignment|ability scores?)$/;
const ABILITY_WORD = /^(strength|dexterity|constitution|intelligence|wisdom|charisma)$/i;

/** When a feature's text says it's used: 'a' | 'b' | 'r' | '' (and onHit / onMiss / onDamaged / onFall hints). */
export function whenOf(text) {
  const t = String(text || '');
  const tab = /\b(use|using|take|spend|expend)[^.]{0,40}\byour reaction\b|\bas a reaction\b|\b1 reaction\b/i.test(t) ? 'r'
    : /\bas a bonus action\b|\buse a bonus action\b|\byour bonus action\b|\b1 bonus action\b/i.test(t) ? 'b'
      : /\bas an action\b|\buse (?:an|your) action\b|\b1 action\b/i.test(t) ? 'a' : '';
  return {
    tab,
    onHit: /\bwhen you hit\b|\bon a hit\b|\bafter you hit\b/i.test(t),
    onMissed: /\bwhen a creature misses you\b|\bmisses you with\b/i.test(t),
    onDamaged: /\bwhen you take (?:\w+ )?damage\b|\bwhen (?:a creature hits you|an attacker[^.]*hits you)\b|\bwhen you are hit\b/i.test(t),
  };
}
/** What a feature's text says it costs: { ki: 1 } | { sup: 1 } | { sp: 2 } | null. */
export function costOf(text) {
  const t = String(text || '');
  let m = /\bspend\s+(\d+|one|two)\s+ki point/i.exec(t);
  if (m) return { ki: wordNum(m[1]) };
  if (/\bexpend(?:ing)?\s+(?:one|a)\s+superiority die\b|\bexpend one superiority die\b/i.test(t)) return { sup: 1 };
  m = /\bspend\s+(\d+|one|two|three)\s+sorcery points?\b/i.exec(t);
  if (m) return { sp: wordNum(m[1]) };
  if (/\bexpend (?:one|a) (?:use of )?(?:your )?bardic inspiration\b/i.test(t)) return { bi: 1 };
  return null;
}
const wordNum = (w) => ({ one: 1, two: 2, three: 3 })[String(w).toLowerCase()] || +w || 1;
/** A die a feature rolls ("1d10 + 8", "the superiority die", "Superiority Dice (d8)") → sides, or 0. */
export function dieOf(text) {
  const m = /\b\d*d(4|6|8|10|12)\b/i.exec(String(text || ''));
  return m ? +m[1] : 0;
}
/** A save a feature asks for ("a Strength saving throw (DC 15)", "a CON saving throw (DC 13)") → { a, dc } or null. */
export function saveOf(text) {
  const t = String(text || '');
  const m = /\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma|STR|DEX|CON|INT|WIS|CHA)\s+sav(?:ing throw|e)\b[^.]{0,20}?\(DC\s*(\d+)\)/i.exec(t)
    || /\bDC\s*(\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving throw/i.exec(t);
  if (!m) return null;
  const [ab, dc] = /^\d+$/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
  return { a: ab.slice(0, 3).toLowerCase(), dc: +dc };
}
/** "choose one creature you can see within 30 ft" → 30 (and a target to pick), or 0. */
export function reachOf(text) {
  const m = /\b(?:creature|target|ally|enemy|foe)[^.]{0,30}?within\s+(\d+)\s*(?:ft|feet)/i.exec(String(text || ''));
  return m ? +m[1] : 0;
}

/**
 * Split Features & Traits text (and the Actions box) into features: [{ n, txt, sec ('class' | 'species' | 'feat' |
 * 'other'), cls (e.g. 'fighter'), parent, uses: [{ n?, per?, tab? }], pick (a subclass named under it) }].
 */
export function splitFeatures(feats) {
  const out = [];
  let sec = 'other';
  let cls = '';
  let top = null;
  let cur = null;
  const add = (f) => {
    out.push(f);
    return f;
  };
  for (const raw of String(feats || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = /^===\s*(.+?)\s*===$/.exec(line);
    if (h) {
      const H = h[1].toLowerCase();
      sec = /species|race|traits$/.test(H) && !/features/.test(H) ? 'species' : /^feats?$/.test(H) ? 'feat' : /features/.test(H) ? 'class' : 'other';
      cls = sec === 'class' ? H.replace(/\s*features$/, '').trim() : '';
      top = cur = null;
      continue;
    }
    const star = /^\*\s*(.+?)\s*(?:•\s*(.*))?$/.exec(line);
    if (star) {
      top = cur = add({ n: star[1].trim(), src: (star[2] || '').trim(), txt: '', sec, cls, parent: '', uses: [], pick: '' });
      continue;
    }
    if (line.startsWith('|')) {
      const u = USE.exec(line);
      if (u && (u[2] || u[4])) {
        const use = { n: u[1] ? u[1].replace(/^(Maneuvers|Metamagic)\s*[-:]\s*/i, '').trim() : '', per: u[3] ? u[3].toLowerCase() : '', max: u[2] ? +u[2] : 0, tab: u[4] ? TAB[u[4].toLowerCase()] || '' : '' };
        if (use.n && use.max) use.tab = ''; // "Ki Points: 5 / Short Rest • Special": a pool of uses, not an action
        (cur || top || add({ n: use.n || 'Feature', src: '', txt: '', sec, cls, parent: '', uses: [], pick: '' })).uses.push(use);
        continue;
      }
      const s = SUB.exec(line);
      if (s && top) {
        if (ABILITY_WORD.test(s[1])) {
          cur = top; // a feat's ability choice ("| Charisma •"): its text belongs to the feat
          continue;
        }
        cur = add({ n: s[1].trim(), src: (s[2] || '').trim(), txt: '', sec, cls, parent: top.n, uses: [], pick: '' });
        continue;
      }
      // "| Battle Master", "| The Hexblade": what was picked under this feature (a subclass, a pact)
      if (top && !top.pick) top.pick = line.replace(/^\|\s*/, '').trim();
      continue;
    }
    if (cur) cur.txt += (cur.txt ? ' ' : '') + line;
  }
  for (const f of out) f.txt = f.txt.replace(/\s+/g, ' ').trim();
  return out;
}

/** The Actions box: [{ n, txt, tab ('a' | 'b' | 'r' | 's' special), use: { max, per } | null }]. */
export function splitActions(acts) {
  const out = [];
  let tab = 'a';
  let cur = null;
  const lines = String(acts || '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) continue;
    const h = /^===\s*(.+?)\s*===$/.exec(line);
    if (h) {
      const H = h[1].toLowerCase();
      tab = /bonus/.test(H) ? 'b' : /reaction/.test(H) ? 'r' : /special/.test(H) ? 's' : 'a';
      cur = null;
      continue;
    }
    const indented = /^\s{2,}/.test(raw);
    // a name: not indented, short, no full stop at the end (the Actions box puts its text on indented lines)
    if (!indented && line.length <= 60 && !/[.,;:]$/.test(line) && !/^standard actions$/i.test(line) && !/^(you|your|as|when|if|the|a|an|this|on|after|until|while|once)\b/i.test(line)) {
      const m = /^(.+?)\s*•\s*(\d+)\s*\/\s*(Short|Long)\s+Rest\s*$/i.exec(line);
      cur = { n: (m ? m[1] : line).replace(/^(Maneuvers|Metamagic)\s*[-:]\s*/i, '').trim(), txt: '', tab, use: m ? { max: +m[2], per: m[3].toLowerCase() } : null };
      out.push(cur);
      continue;
    }
    if (/^standard actions$/i.test(line)) {
      cur = null;
      i++; // the list of standard actions under it
      continue;
    }
    if (cur) cur.txt += (cur.txt ? ' ' : '') + line;
  }
  for (const a of out) a.txt = a.txt.replace(/\s+/g, ' ').trim();
  return out;
}

// ---- the built-in list (names and when the app offers them; short wording of our own)
/** Battle Master maneuvers: `when`: 'hit' (after the DM says Hit, adds the die to damage) | 'atk' (adds the die to the
 *  attack roll) | 'missed' (a reaction when a melee attack misses you) | 'dmg' (a reaction when you take melee damage) |
 *  'action' | 'bonus' | 'move'. `save`: the target's save against the maneuver DC. */
export const MANEUVERS = {
  'commanders strike': { tab: 'a', when: 'action', i: 'cmd', m: 'Give up one of your attacks and your bonus action: an ally attacks with their reaction and adds your superiority die to its damage.', ally: 1, alsoB: 1 },
  'precision attack': { tab: 'a', when: 'atk', i: 'prec', m: 'Add your superiority die to an attack roll (before the DM decides).' },
  'trip attack': { tab: 'a', when: 'hit', i: 'trip', m: 'On a hit: add the die to the damage; a Large or smaller target makes a Strength save or falls prone.', save: 'str', cond: 'prone' },
  'pushing attack': { tab: 'a', when: 'hit', i: 'shove', m: 'On a hit: add the die to the damage; a Large or smaller target makes a Strength save or is pushed up to 15 ft away.', save: 'str' },
  'menacing attack': { tab: 'a', when: 'hit', i: 'scare', m: 'On a hit: add the die to the damage; the target makes a Wisdom save or is frightened of you until the end of your next turn.', save: 'wis', cond: 'frightened', dur: 6 },
  'disarming attack': { tab: 'a', when: 'hit', i: 'disarm', m: 'On a hit: add the die to the damage; the target makes a Strength save or drops what it holds.', save: 'str' },
  'goading attack': { tab: 'a', when: 'hit', i: 'scare', m: 'On a hit: add the die to the damage; the target makes a Wisdom save or has disadvantage attacking anyone but you.', save: 'wis' },
  'distracting strike': { tab: 'a', when: 'hit', i: 'prec', m: 'On a hit: add the die to the damage; the next attack on the target by someone else has advantage.' },
  'feinting attack': { tab: 'b', when: 'bonus', i: 'prec', m: 'Bonus action: advantage on your next attack against a creature within 5 ft this turn; add the die to its damage on a hit.' },
  'lunging attack': { tab: 'a', when: 'hit', i: 'dash', m: 'Reach 5 ft further for one melee attack; add the die to its damage on a hit.' },
  'maneuvering attack': { tab: 'a', when: 'hit', i: 'dash', m: 'On a hit: add the die to the damage; an ally can move half their speed without provoking the target.' },
  'riposte': { tab: 'r', when: 'missed', i: 'ripo', m: 'Reaction when a creature misses you with a melee attack: attack it, adding the die to the damage on a hit.' },
  'parry': { tab: 'r', when: 'dmg', i: 'dodge', m: 'Reaction when you take melee damage: reduce it by the die + your Dexterity modifier.' },
  'rally': { tab: 'b', when: 'bonus', i: 'heal', m: 'Bonus action: an ally who can see or hear you gains temporary HP equal to the die + your Charisma modifier.', ally: 1 },
  'sweeping attack': { tab: 'a', when: 'hit', i: 'sword', m: 'On a melee hit: another creature within 5 ft of the target may take the die as damage if your roll would hit it.' },
  'evasive footwork': { tab: 'a', when: 'move', i: 'dis', m: 'When you move: add the die to your AC until you stop moving.' },
};
/** Common feats: `react` names a reaction the app offers; `toggle` a −5/+10 switch on attacks; `luck` a counter. */
export const FEATS = {
  'sentinel': { m: 'Your opportunity attacks stop the target (speed 0); Disengage doesn’t help them; you can strike back when a creature next to you attacks someone else.', react: 'Sentinel strike' },
  'polearm master': { m: 'A bonus-action attack with the butt end (d4); opportunity attacks when a creature enters your reach.', bonusAtk: 'Butt end', d: 4 },
  'great weapon master': { m: 'A heavy melee weapon attack can take −5 to hit for +10 damage; a crit or a kill gives a bonus-action attack.', toggle: 'heavy' },
  'sharpshooter': { m: 'A ranged weapon attack can take −5 to hit for +10 damage; no disadvantage at long range; cover doesn’t count.', toggle: 'ranged' },
  'shield master': { m: 'Shove with your shield as a bonus action after you attack; add your shield to Dexterity saves.' },
  'war caster': { m: 'Advantage on concentration saves; cast a spell as an opportunity attack.' },
  'crossbow expert': { m: 'No disadvantage for ranged attacks next to enemies; a hand crossbow attack as a bonus action.' },
  'lucky': { m: 'Three luck points a day: roll another d20 for an attack, check or save (yours or one against you).', luck: 3 },
  'mage slayer': { m: 'A reaction attack against a spellcaster next to you; advantage on saves against their spells.' },
  'alert': { m: '+5 initiative; you can’t be surprised; hidden attackers don’t get advantage against you.' },
  'tough': { m: 'Two more hit points per level.' },
  'mobile': { m: '+10 ft speed; Dash ignores difficult terrain; no opportunity attacks from creatures you attacked.' },
};

/** Superiority dice by Battle Master level: { n, die } (d8 at 3, d10 at 10, d12 at 18; 4 dice, 5 at 7, 6 at 15). */
export function superiority(bmLevel) {
  if (bmLevel < 3) return { n: 0, die: 0 };
  return { n: bmLevel >= 15 ? 6 : bmLevel >= 7 ? 5 : 4, die: bmLevel >= 18 ? 12 : bmLevel >= 10 ? 10 : 8 };
}

// ---- everything together: the resources, action tiles and traits a character's sheet gives them
const RES_IDS = [[/^ki( points)?$/, 'ki'], [/^superiority dic?e/, 'sup'], [/^sorcery points?$/, 'sp'], [/^rage$/, 'rage'], [/^second wind$/, 'sw'],
  [/^action surge$/, 'as'], [/^bardic inspiration$/, 'bi'], [/^channel divinity/, 'cd'], [/^wild shape$/, 'ws'], [/^(lucky|luck points?)$/, 'luck'],
  [/^arcane recovery$/, 'ar'], [/^lay on hands/, 'loh']];
const GOLD = /points|dice|inspiration|channel|luck|recovery|pool/i;
/** A short, steady id for a feature read from the sheet ("Hexblade’s Curse" → "fhxbldsc"): [a-z0-9]{1,8}. */
export function featId(name) {
  const n = norm(name);
  for (const [re, id] of RES_IDS) if (re.test(n)) return id;
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 'f' + h.toString(36).slice(0, 6);
}
const SUBCLASS_PARENT = /^(martial archetype|monastic tradition|otherworldly patron|sorcerous origin|primal path|bard college|divine domain|druid circle|sacred oath|ranger archetype|roguish archetype|arcane tradition|fighting style)$/;
const ICON_GUESS = [[/heal|wind|regain|hit points/i, 'heal'], [/curse|hex/i, 'curse'], [/telepath|speech|mind/i, 'mind'], [/push|pull|shove/i, 'shove'],
  [/dash|step|move/i, 'dash'], [/dodge|defen|parry|deflect/i, 'dodge'], [/pact weapon|weapon/i, 'sword'], [/convert|points|sorcery/i, 'spark'], [/rage/i, 'rage'], [/surge/i, 'surge']];
const iconFor = (n, txt) => (ICON_GUESS.find(([re]) => re.test(n)) || ICON_GUESS.find(([re]) => re.test(txt)) || [null, 'star'])[1];

/**
 * A character's sheet, read: { res: [{ id, n, max, per, kind: 'g' gold counter | 'rd' red limited use, dice: [sides…] }],
 * acts: [{ id, n, tab, txt (the player's own words), cost, die, save, rng, i, when, man, feat, ally, free }],
 * traits: [{ n, sub, txt }], feats: [names] }.
 */
export function sheetFeatures(c) {
  const feats = splitFeatures(c && c.feats);
  const box = splitActions(c && c.acts);
  const res = new Map();
  const acts = [];
  const traits = [];
  const feat = [];
  const addRes = (name, max, per, gold) => {
    const id = featId(name);
    if (!max || res.has(id)) return res.get(id);
    const r = { id, n: name.replace(/\s+points?$/i, '').replace(/^superiority dic?e$/i, 'Superiority'), max: Math.min(40, max), per: per || 'long', kind: gold || GOLD.test(name) ? 'g' : 'rd', dice: [] };
    res.set(id, r);
    return r;
  };
  const boxText = new Map(box.map((a) => [norm(a.n), a]));
  const textOf = (n, fallback) => {
    const a = boxText.get(norm(n));
    // the Actions box's own words for an action win (unless it was cut short); else the feature's
    return a && (a.txt.length >= 60 || a.txt.length > String(fallback || '').length) ? a.txt : fallback || (a ? a.txt : '');
  };
  // a named action under a feature ("Flurry of Blows" under Ki): its words are the bit of the parent's text about it
  const slice = (parent, n) => {
    const i = parent.toLowerCase().indexOf(String(n).toLowerCase());
    return i < 0 ? '' : parent.slice(i, i + 260);
  };
  const seen = new Set();
  const addAct = (a) => {
    const k = norm(a.n);
    if (!k || seen.has(k)) return;
    seen.add(k);
    acts.push(a);
  };
  for (const f of feats) {
    const key = norm(f.n);
    if (f.sec === 'feat') feat.push(f.n);
    for (const u of f.uses) if (u.max && u.per) addRes(u.n || f.n, u.max, u.per, !!u.n);
    if (BOILER.test(key) && !f.uses.some((u) => u.n)) continue;
    // a subclass, pact or style named under a feature ("Martial Archetype | Battle Master"): a trait chip of its own
    if (SUBCLASS_PARENT.test(key) || f.pick) {
      if (f.pick) traits.push({ n: f.pick, sub: f.cls || f.sec, txt: f.txt || f.n });
      if (SUBCLASS_PARENT.test(key) && !f.txt) continue;
    }
    const man = MANEUVERS[key];
    const ft = FEATS[key.replace(/ (strength|dexterity|constitution|intelligence|wisdom|charisma)$/, '')];
    const w = whenOf(f.txt);
    const own = f.uses.find((u) => !u.n || norm(u.n) === key);
    // a feature that names its own actions (Ki: Flurry of Blows…; Martial Arts: Unarmed Strike) is not a tile itself
    const container = f.uses.some((u) => u.n && !u.max && norm(u.n) !== key) && !(own && own.tab);
    const tab = man ? man.tab : container || f.sec === 'feat' ? '' : (own && own.tab) || w.tab;
    const cost = man ? { sup: 1 } : costOf(f.txt);
    if (ft) traits.push({ n: f.n, sub: 'feat', txt: f.txt || ft.m, feat: key });
    // named actions under this feature ("Ki: Flurry of Blows, Patient Defense…", "Martial Arts: Unarmed Strike")
    for (const u of f.uses) {
      if (!u.n || u.max || norm(u.n) === key) continue;
      const txt = textOf(u.n, slice(f.txt, u.n) || f.txt);
      const tb = u.tab || whenOf(txt).tab;
      if (!tb) continue;
      addAct({ id: featId(u.n), n: u.n, tab: tb, txt, cost: costOf(txt), die: dieOf(txt), save: saveOf(txt), rng: reachOf(txt), i: iconFor(u.n, txt), parent: f.n });
    }
    if (ft) continue;
    if (man) {
      addAct({ id: featId(f.n), n: f.n, tab: man.tab, txt: f.txt, cost: { sup: 1 }, die: 0, save: man.save ? { a: man.save, dc: 0 } : null, i: man.i, man: key, when: man.when, ally: !!man.ally, alsoB: !!man.alsoB });
      continue;
    }
    if (tab) {
      addAct({ id: featId(f.n), n: f.n, tab, txt: textOf(f.n, f.txt), cost, die: dieOf(f.txt), save: saveOf(f.txt), rng: reachOf(f.txt), i: iconFor(f.n, f.txt), use: own && own.max ? featId(f.n) : '' });
      continue;
    }
    // used "on a hit" with a cost (Stunning Strike), or a special that spends something (Quickened Spell): a tile that
    // doesn't use up the action
    if (!container && f.sec !== 'feat' && (w.onHit || (own && !own.tab)) && cost) {
      addAct({ id: featId(f.n), n: f.n, tab: 'a', txt: f.txt, cost, die: dieOf(f.txt), save: saveOf(f.txt), rng: 5, i: iconFor(f.n, f.txt), free: 1, onHit: w.onHit });
      continue;
    }
    if (f.sec !== 'feat' && f.uses.some((u) => u.max) && !f.uses.some((u) => u.n)) {
      addAct({ id: featId(f.n), n: f.n, tab: 'a', txt: f.txt, cost: null, die: dieOf(f.txt), save: saveOf(f.txt), rng: reachOf(f.txt), i: iconFor(f.n, f.txt), use: featId(f.n), free: 1 });
      continue;
    }
    traits.push({ n: f.n, sub: f.parent ? norm(f.parent) : f.cls || f.sec, txt: f.txt || f.n });
  }
  // the Actions box: anything it names that the features didn't (its sections say which tab)
  for (const a of box) {
    const k = norm(a.n);
    if (a.use) addRes(a.n, a.use.max, a.use.per);
    if (seen.has(k) || a.tab === 's' || (a.use && /dic?e|points?$/i.test(a.n))) continue;
    if (feats.some((f) => norm(f.n) === k && (f.sec === 'feat' || !whenOf(f.txt).tab))) continue;
    addAct({ id: featId(a.n), n: a.n, tab: a.tab, txt: a.txt, cost: costOf(a.txt), die: dieOf(a.txt), save: saveOf(a.txt), rng: reachOf(a.txt), i: iconFor(a.n, a.txt), use: a.use ? featId(a.n) : '' });
  }
  // superiority dice: d8 from "4d8 superiority dice" (Combat Superiority), plus one from Superior Technique ("a d6")
  const sup = res.get('sup');
  const supText = feats.map((f) => f.txt).join(' ');
  const bm = /(\d+)d(8|10|12) superiority dice/i.exec(supText);
  const tech = /gain one superiority die, which is a d(\d+)/i.exec(supText);
  if (sup) sup.dice = Array(sup.max).fill(bm ? +bm[2] : 8);
  if (tech) {
    const r = sup || addRes('Superiority Dice', 0, 'short', true) || { id: 'sup', n: 'Superiority', max: 0, per: 'short', kind: 'g', dice: [] };
    if (!res.has('sup')) res.set('sup', r);
    r.dice.push(+tech[1]);
    r.max = r.dice.length;
  }
  for (const f of feat) {
    const ft = FEATS[norm(f).replace(/ (strength|dexterity|constitution|intelligence|wisdom|charisma)$/, '')];
    if (ft && ft.luck) addRes('Lucky', ft.luck, 'long', true);
  }
  return { res: [...res.values()], acts, traits, feats: feat };
}
