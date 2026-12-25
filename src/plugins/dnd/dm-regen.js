// @ts-check
// Monsters that don't stay hurt (the DM table only, dm-play.js): Regeneration heals at the start of its turn unless damage
// that stops it (a troll's acid or fire) landed since its last one, with a card that shows it and can change it; at 0 hit
// points the card asks whether it gets up. Undead Fortitude asks for its Constitution save. The DM can overrule all of it.
import { game } from '../table-api.js';
import { dock } from '../play/index.js';
import { regenOf, fortitudeOf } from '../../rules/mon-refs.js';
import { damageTypesIn } from '../../rules/combat/read.js';
import { monOf } from './creature-facts.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: startSave, healTok, log */
let api = null;
export const regenStart = (/** @type {any} */ a) => (api = a);

/** @type {Map<string, Set<string>>} token id → the damage types it took since its last turn started */
const TOOK = new Map();
/** @type {Map<string, HTMLElement>} token id → its open card */
const CARD = new Map();
const dead = (t) => (t.cond || []).includes('dead');
/** The types of a damage roll: those that got through (`took`), those it or a save round says it has, else read from its words. */
export const typesOf = (roll) => (roll && roll.took && roll.took.filter((p) => p.n > 0).map((p) => p.type).filter(Boolean)) || (roll && roll.types && roll.types.some(Boolean) && roll.types.filter(Boolean)) || damageTypesIn(roll ? `${(roll.bonus || []).map((b) => b.k).join(' ')} ${roll.type || ''} ${roll.label || ''}` : '');

function card(t, html, onClick) {
  shut(t.id);
  const el = document.createElement('div');
  el.className = 'round dnRd dnRegen';
  el.innerHTML = html;
  el.addEventListener('click', onClick(el));
  dock(el);
  CARD.set(t.id, el);
}
function shut(id) {
  const el = CARD.get(id);
  if (el) el.remove();
  CARD.delete(id);
}
const words = (g) => [g.stop.length ? `${g.stop.join(' or ')} damage` : '', g.unless].filter(Boolean).join(', or ');

/** A creature's turn starts. */
export function onTurn(t) {
  for (const [id] of CARD) if (id !== t.id && !(game.tokById(id) && dead(game.tokById(id)))) shut(id); // its turn is over
  const g = regenOf(monOf(t));
  const took = TOOK.get(t.id) || new Set();
  TOOK.delete(t.id);
  if (!g || dead(t) || !(t.hpMax > 0) || t.hp >= t.hpMax || (g.up && !(t.hp > 0))) return;
  const stopped = g.stop.filter((x) => took.has(x));
  let gained = 0;
  const heal = () => {
    const was = t.hp;
    api.healTok(t, g.n, t, {});
    gained = t.hp - was;
  };
  if (!stopped.length) heal();
  const w = words(g);
  card(t, `<h4>Regeneration</h4><div class="sub">${esc(t.nm || 'It')} regains ${g.n} hit points at the start of its turn${stopped.length ? `, but it took ${esc(stopped.join(' and '))} damage` : ''}.</div>${w ? `<label class="sub"><input type="checkbox"${stopped.length ? ' checked' : ''}> No healing: ${esc(w)}</label>` : ''}<div class="row"><button data-k="ok" title="Close">OK</button></div>`, () => (e) => {
    if (e.target.closest('[data-k]')) return shut(t.id);
    if (!e.target.matches('input')) return;
    if (!e.target.checked) return heal();
    game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: Math.max(1, t.hp - gained) } });
    api.log(t, [[t.nm || 'It', 1], [' doesn’t regenerate this turn']], true);
  });
}

/** Damage landed (hooks.landed). */
export function onLanded(t, dmg, roll) {
  if (!t || t.k === 'p' || !(dmg > 0)) return;
  const m = monOf(t);
  const g = regenOf(m);
  const types = typesOf(roll);
  if (g) {
    const S = TOOK.get(t.id) || new Set();
    for (const x of types) S.add(x);
    TOOK.set(t.id, S);
  }
  if (t.hp > 0 || !dead(t)) return;
  if (fortitudeOf(m) && !types.includes('radiant') && !/critical/i.test((roll && roll.label) || '')) {
    api.startSave({ targets: [t.id], a: 'con', dc: 5 + dmg, why: `${t.nm || m.n}: Undead Fortitude`, up1: 'Undead Fortitude' });
  } else if (g && !g.up) {
    const stopped = g.stop.filter((x) => (TOOK.get(t.id) || new Set()).has(x));
    card(t, `<h4>${esc(t.nm || m.n)} is at 0 hit points</h4><div class="sub">It dies only if it starts its turn at 0 and doesn’t regenerate${stopped.length ? `: it took ${esc(stopped.join(' and '))} damage, so it won’t` : ''}.</div><div class="row"><button data-k="up" class="${stopped.length ? '' : 'primary'}" title="On its turn: it regains ${g.n} hit points and gets up">Regenerates (${g.n})</button><button data-k="dead" class="${stopped.length ? 'primary' : ''}" title="It is dead">Stays dead</button></div>`, () => (e) => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      shut(t.id);
      if (k.dataset.k !== 'up' || !dead(t)) return;
      TOOK.delete(t.id);
      api.healTok(t, g.n, t, {});
    });
  }
}
