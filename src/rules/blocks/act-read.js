// TM1.12.0: the rules an action everyone has gives the bar (Dash, Grapple, Help, the opportunity attack…), read from
// its slot in slots/actions.slots.json. Apart from blocks/read.js because the bar builds these in every first download
// (the actions file comes with it, tm1.12.0-plan.md Q2). Pure functions.

const list = (v) => (Array.isArray(v) ? v : []);
const blocks = (s) => [...list(s.hit), ...list(s.fail), ...list(s.save), ...list(s.always)];

/** The rules an action's slot gives, in the order the bar's code has always had them. */
export function actionRules(s) {
  const out = {};
  if (s.aim) out.aim = s.aim;
  if (s.range && s.range.ft) out.rng = s.range.ft;
  for (const b of blocks(s)) {
    if (!b) continue;
    if (b.b === 'speed' && b.dash) out.dash = 1;
    else if (b.b === 'disengage') out.dis = 1;
    else if (b.b === 'contest') out.contest = b.what;
    else if (b.b === 'check' && b.skill) {
      out.chk = b.skill;
      if (b.or) out.chk2 = b.or;
    } else if (b.b === 'buff') out[b.self ? 'self' : 'give'] = b.look; // TM1.12.0: a lasting effect on yourself (Dodge)
    else if (b.b === 'condition' && b.self) out.self = b.cond;
    else if (b.b === 'note') {
      if (b.tell) out.nomech = 'tell';
      if (b.say) out.ann = b.say;
    } else if (b.b === 'item' && b.potion) out.potion = 1;
    else if (b.b === 'trigger') out.trig = b.on; // TM1.12.0
    else if (b.b === 'choose') out.pick = b.of;
    else if (b.b === 'invoke') out.inv = b.slots;
  }
  if (out.pick) delete out.nomech; // it asks, then does what's picked (Ready, Use an item, Take Cover)
  // a contest that takes an attack's place (Grapple, Shove); the bonus-action Shove doesn't
  if (out.contest && out.contest !== 'escape') out.atk = s.replacesAttack ? 1 : 0;
  if (s.tableRule) Object.assign(out, { f: s.tableRule, ann: 1 }); // The DM's table rule (Shove as a bonus action)
  const ORDER = ['dash', 'dis', 'aim', 'rng', 'contest', 'atk', 'nomech', 'ann', 'give', 'chk', 'self', 'chk2', 'potion', 'f', 'trig', 'pick', 'inv'];
  return Object.fromEntries(ORDER.filter((k) => k in out).map((k) => [k, out[k]]));
}

const K = { move: 'mech', interaction: 'int', attack: 'atk' };
const TAB = { action: 'a', bonus: 'b', reaction: 'r' };
/** An action's slot as the bar's slot: { id, i, k, n, m, ...rules, tab }. */
export function barAction(s) {
  return { id: s.id.replace(/^action\./, ''), i: s.icon, k: K[s.kind] || 'mech', n: s.name, m: s.does, ...actionRules(s), ...(s.when === 'free' ? { free: 1 } : {}), tab: TAB[s.when] || '' };
}
