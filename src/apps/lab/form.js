// TM1.0.8: the slot editor's form (tm-maps project-docs/tm1/slots-plan.md §2, §3). Groups of pickers like the plan's
// slot fields, shown only when the slot uses them (Add brings back the rest); each result (hit, failed save…) holds
// effect cards from the block list, nested where blocks hold others, dragged to reorder; a raw JSON tab for the rest.
// Every change goes straight into the draft and calls onChange; adding or removing a card redraws the form.
import { el } from '../../ui/dom.js';
import { BLOCKS, RESULTS, DAMAGE_TYPES, CONDITIONS, ABILITIES, SKILLS, statusOf, notImplemented } from '../../rules/blocks/index.js';
import { diceList } from '../../rules/blocks/dice.js';

const KINDS = ['spell', 'attack', 'ability', 'feat', 'trait', 'item', 'move', 'monster', 'legendary', 'lair', 'reaction', 'interaction'];
const WHEN = [['action', 'Action'], ['bonus', 'Bonus action'], ['reaction', 'Reaction'], ['free', 'Free'], ['move', 'Movement'], ['passive', 'Always on'], ['rider', 'Adds to a hit'], ['long', 'Long cast'], ['legendary', 'Legendary'], ['lair', 'Lair']];
const AIMS = [['', 'Nobody (self or none)'], ['foe', 'A foe'], ['ally', 'An ally'], ['any', 'Any creature'], ['point', 'A point'], ['area', 'An area']];
const SHAPES = ['', 'sphere', 'cube', 'cone', 'line', 'cylinder', 'emanation', 'square'];
const FOR = [['spell', 'Spell rules'], ['monster', 'Monster action rules'], ['action', 'Standard action'], ['feature', 'Feature (words and roll)']];

// ---- reading and writing a value at a path ("range.ft") in the draft; empty values and empty objects go away
const get = (o, path) => path.split('.').reduce((v, k) => (v === null || v === undefined ? undefined : v[k]), o);
function put(o, path, v) {
  const keys = path.split('.');
  const chain = [o];
  let cur = o;
  for (const k of keys.slice(0, -1)) {
    if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k];
    chain.push(cur);
  }
  const last = keys[keys.length - 1];
  if (v === undefined || v === '' || v === false || (typeof v === 'number' && Number.isNaN(v))) delete cur[last];
  else cur[last] = v;
  for (let i = keys.length - 2; i >= 0; i--) if (!Object.keys(chain[i + 1]).length) delete chain[i][keys[i]];
}

/** An input for one value. kind: text, long, int, bool, pick:[[v, label]], dice. */
function input(obj, path, kind, opts, onChange) {
  const v = get(obj, path);
  let node;
  if (kind === 'bool') {
    node = el('input', { attrs: { type: 'checkbox' } });
    node.checked = !!v;
    node.addEventListener('change', () => (put(obj, path, node.checked ? (opts.one ? 1 : true) : false), onChange()));
    return node;
  }
  if (kind === 'pick') {
    node = el('select', {}, (opts.of || []).map(([val, label]) => el('option', { text: label, attrs: { value: val } })));
    node.value = v === undefined ? '' : String(v);
    node.addEventListener('change', () => (put(obj, path, opts.num ? (node.value === '' ? undefined : +node.value) : node.value), onChange()));
    return node;
  }
  node = el(kind === 'long' ? 'textarea' : 'input', { attrs: { type: kind === 'int' ? 'number' : 'text', ...(opts.ph ? { placeholder: opts.ph } : {}), ...(kind === 'long' ? { rows: '3' } : {}) } });
  node.value = v === undefined || v === null ? '' : String(v);
  const read = () => {
    const raw = node.value;
    if (kind === 'int') return raw.trim() === '' ? undefined : +raw;
    if (kind === 'list') return raw.split(',').map((x) => x.trim()).filter(Boolean);
    return raw;
  };
  node.addEventListener('input', () => {
    const val = read();
    put(obj, path, Array.isArray(val) && !val.length ? undefined : val);
    if (kind === 'dice') node.classList.toggle('bad', diceList(node.value) === null);
    onChange();
  });
  if (kind === 'dice') node.classList.toggle('bad', diceList(node.value) === null);
  return node;
}
/** TM1.0.8.1: the Not implemented tickbox — stored only when it differs from what the slot's blocks say. */
function niBox(draft, onChange) {
  const node = el('input', { attrs: { type: 'checkbox', 'aria-label': 'Not implemented' } });
  node.checked = notImplemented(draft);
  node.addEventListener('change', () => {
    const auto = statusOf({ ...draft, ni: undefined }) === 'note';
    if (node.checked === auto) delete draft.ni;
    else draft.ni = node.checked;
    onChange();
  });
  return node;
}
const row = (label, node, title = '') => el('label', { class: 'fr', attrs: title ? { title } : {} }, [el('span', { text: label }), node]);
const opt = (list) => list.map((x) => (Array.isArray(x) ? x : [x, x || '—']));

// ---- the groups of slot fields: [key, label, shown(draft), fields: [path, label, kind, opts]]
const GROUPS = [
  ['spell', 'Spell', (d) => d.kind === 'spell', [['level', 'Level', 'int'], ['school', 'School', 'text'], ['ritual', 'Ritual', 'bool'], ['components', 'Components', 'text'], ['conc', 'Concentration', 'bool'], ['classes', 'Classes', 'list', { ph: 'wizard, sorcerer' }]]],
  ['timing', 'Timing and cost', (d) => d.cast || d.dur || d.cost, [['cast', 'Casting time', 'text', { ph: '1 action' }], ['dur', 'Duration', 'text', { ph: 'Up to 1 minute' }], ['cost', 'Cost', 'text', { ph: '1 ki, 1 / short rest' }], ['replacesAttack', 'Replaces one attack', 'bool']]],
  ['range', 'Range and area', (d) => d.range || d.aim || d.area || d.target, [['range.say', 'Range (as written)', 'text', { ph: '60 feet' }], ['range.ft', 'Range ft', 'int'], ['range.long', 'Long range ft', 'int'], ['aim', 'Aims at', 'pick', { of: AIMS }], ['target', 'Targets (as written)', 'text', { ph: 'one, allies:3' }],
    ['area.sh', 'Area shape', 'pick', { of: opt(SHAPES) }], ['area.ft', 'Area size ft', 'int'], ['area.w', 'Line width ft', 'int'], ['area.from', 'Starts at', 'pick', { of: [['', '—'], ['point', 'A point in range'], ['self', 'The caster']] }], ['area.wall', 'A wall', 'bool', { one: 1 }]]],
  ['roll', 'Roll', (d) => d.roll, [['roll.attack', 'Attack roll', 'pick', { of: [['', 'None'], ['m', 'Melee'], ['r', 'Ranged'], ['any', 'Melee or ranged'], ['w', 'With a melee weapon you hold']] }], ['roll.bonus', 'To hit (monsters)', 'int'], ['roll.save', 'Saving throw', 'pick', { of: opt(['', ...ABILITIES]) }], ['roll.dc', 'DC (monsters)', 'int'],
    ['roll.half', 'Half damage on a save', 'bool'], ['roll.foes', 'Every enemy within ft of the spot saves', 'int'], ['roll.dur', 'Lasts (seconds)', 'int'], ['roll.at0', 'Condition at 0 HP', 'pick', { of: opt(['', ...CONDITIONS]) }]]],
  ['scale', 'Scaling', (d) => d.scale, [['scale.cantrip', 'Cantrip (5th, 11th, 17th)', 'bool'], ['scale.slot.per', 'Higher slots add', 'pick', { of: [['', '—'], ['dmg', 'Damage'], ['heal', 'Healing'], ['temp', 'Temp HP'], ['targets', 'Targets'], ['darts', 'Darts'], ['other', 'Something else (words)']] }], ['scale.slot.from', 'From slot level', 'int'], ['scale.slot.every', 'Every N levels', 'int'], ['scale.slot.add', 'Adds (flat)', 'int'], ['scale.slot.area', 'Area grows (ft)', 'int'], ['scale.slot.text', 'Words', 'text']]],
];

/**
 * The form for one slot draft. `ctx`: { recipes: [names], icons: { name: svg }, onChange(), onPlayRecipe(name) }.
 * Returns the form element; it redraws itself when cards are added or removed.
 */
export function slotForm(draft, ctx) {
  const root = el('div', { class: 'sf' });
  const changed = () => ctx.onChange();
  let raw = false;
  function draw() {
    const tabs = el('div', { class: 'tabs' }, [['form', 'Form'], ['json', 'Raw JSON']].map(([k, t]) => {
      const b = el('button', { class: 'b' + ((k === 'json') === raw ? ' on' : ''), text: t, attrs: { type: 'button' } });
      b.addEventListener('click', () => {
        raw = k === 'json';
        draw();
      });
      return b;
    }));
    root.replaceChildren(tabs, raw ? jsonTab() : formTab());
  }
  function jsonTab() {
    const ta = el('textarea', { class: 'json', attrs: { spellcheck: 'false', 'aria-label': 'The slot as JSON' } });
    ta.value = JSON.stringify(draft, null, 1);
    const note = el('div', { class: 'warn' });
    const apply = el('button', { class: 'b', text: 'Apply', attrs: { type: 'button', title: 'Use this JSON for the slot' } });
    apply.addEventListener('click', () => {
      try {
        const v = JSON.parse(ta.value);
        if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not one slot');
        for (const k of Object.keys(draft)) delete draft[k];
        Object.assign(draft, v);
        note.textContent = '';
        changed();
        raw = false;
        draw();
      } catch (e) {
        note.textContent = 'Not valid JSON: ' + e.message;
      }
    });
    return el('div', {}, [ta, apply, note]);
  }
  function formTab() {
    const box = el('div', {});
    // who it is: always shown
    const icons = el('div', { class: 'icons', attrs: { role: 'radiogroup', 'aria-label': 'Icon' } }, Object.entries(ctx.icons).map(([k, svg]) => {
      const b = el('button', { class: 'ic' + (draft.icon === k ? ' on' : ''), attrs: { type: 'button', title: k, 'aria-label': k }, data: { icon: k } });
      if (ctx.kindColour) b.style.color = ctx.kindColour(draft); // TM1.9.0: coloured by the slot's kind
      b.innerHTML = svg;
      b.addEventListener('click', () => {
        put(draft, 'icon', draft.icon === k ? undefined : k);
        icons.querySelectorAll('.ic').forEach((x) => x.classList.toggle('on', x.dataset.icon === draft.icon));
        changed();
      });
      return b;
    }));
    box.append(el('h3', { class: 'sec', text: 'Who it is' }),
      row('Name', input(draft, 'name', 'text', {}, changed)),
      row('Kind', input(draft, 'kind', 'pick', { of: opt(['', ...KINDS]) }, () => (changed(), draw()))),
      row('When', input(draft, 'when', 'pick', { of: [['', '—'], ...WHEN] }, changed)),
      row('Rules', input(draft, 'for', 'pick', { of: [['', 'Words only'], ...FOR] }, changed), 'How the table reads this slot'),
      row('Source', input(draft, 'src', 'text', { ph: 'SRD, PHB, XGtE…' }, changed)),
      row('From', input(draft, 'from', 'text', { ph: 'class, race, feat, monster…' }, changed)),
      row('Hover text', input(draft, 'does', 'long', { ph: 'One line, in our own words' }, changed)),
      row('DM only', input(draft, 'dmOnly', 'bool', {}, changed)),
      row('Not implemented', niBox(draft, changed), 'The table doesn’t act on it yet: greyed in the list and nothing plays. Ticked by itself when the slot is only a DM note.'),
      el('div', { class: 'fr' }, [el('span', { text: 'Icon' }), icons]));
    const hidden = [];
    for (const [key, label, shown, fields] of GROUPS) {
      const used = shown(draft) || fields.some(([p]) => get(draft, p) !== undefined);
      if (!used && !root.open?.has(key)) {
        hidden.push([key, label]);
        continue;
      }
      box.append(el('h3', { text: label }), ...fields.map(([p, l, kind, o = {}]) => row(l, input(draft, p, kind, o, changed))));
    }
    // effects: one list per result
    box.append(el('h3', { class: 'sec', text: 'What it does' }));
    const results = Object.keys(RESULTS).filter((k) => Array.isArray(draft[k]));
    for (const k of results) box.append(blockList(draft, k, RESULTS[k], 0));
    const addResult = el('select', { attrs: { 'aria-label': 'Add effects for a result' } }, [el('option', { text: '+ Effects for…', attrs: { value: '' } }), ...Object.entries(RESULTS).filter(([k]) => !results.includes(k)).map(([k, t]) => el('option', { text: t, attrs: { value: k } }))]);
    addResult.addEventListener('change', () => {
      if (!addResult.value) return;
      draft[addResult.value] = [];
      changed();
      draw();
    });
    box.append(addResult);
    // animation
    const anim = el('select', { attrs: { 'aria-label': 'Animation' } }, [el('option', { text: 'Plain one for its kind', attrs: { value: '' } }), ...ctx.recipes.map((n) => el('option', { text: n, attrs: { value: n } }))]);
    anim.value = (draft.anim && draft.anim.use) || '';
    anim.addEventListener('change', () => {
      put(draft, 'anim.use', anim.value || undefined);
      changed();
      if (anim.value) ctx.onPlayRecipe(anim.value);
    });
    const playIt = el('button', { class: 'b', text: '▶', attrs: { type: 'button', title: 'Play this animation' } });
    playIt.addEventListener('click', () => ctx.onPlayRecipe(anim.value || ''));
    box.append(el('h3', { class: 'sec', text: 'Animation' }), el('div', { class: 'fr' }, [el('span', { text: 'Recipe' }), el('div', { class: 'line' }, [anim, playIt])]));
    if (hidden.length) {
      const add = el('select', { attrs: { 'aria-label': 'Show more fields' } }, [el('option', { text: '+ More fields…', attrs: { value: '' } }), ...hidden.map(([k, t]) => el('option', { text: t, attrs: { value: k } }))]);
      add.addEventListener('change', () => {
        (root.open ||= new Set()).add(add.value);
        draw();
      });
      box.append(add);
    }
    return box;
  }
  // a list of effect cards (owner[key]), with an Add menu; cards drag to reorder within their list
  function blockList(owner, key, title, depth) {
    const list = owner[key];
    const wrap = el('div', { class: 'bl' + (depth ? ' nest' : '') });
    const head = el('div', { class: 'blh' }, [el('b', { text: title })]);
    if (!depth) {
      const drop = el('button', { class: 'x', text: '×', attrs: { type: 'button', title: `Remove “${title}”` } });
      drop.addEventListener('click', () => {
        delete owner[key];
        changed();
        draw();
      });
      head.append(drop);
    }
    wrap.append(head);
    list.forEach((b, i) => wrap.append(card(list, i, depth)));
    const groups = {};
    for (const [k, d] of Object.entries(BLOCKS)) (groups[d.group] ||= []).push([k, d]);
    const add = el('select', { attrs: { 'aria-label': 'Add an effect to ' + title } }, [el('option', { text: '+ Add effect', attrs: { value: '' } }),
      ...Object.entries(groups).map(([g, items]) => el('optgroup', { attrs: { label: g } }, items.map(([k, d]) => el('option', { text: d.label + (d.acts ? '' : ' (DM note)'), attrs: { value: k } }))))]);
    add.addEventListener('change', () => {
      if (!add.value) return;
      list.push({ b: add.value });
      changed();
      draw();
    });
    wrap.append(add);
    return wrap;
  }
  function card(list, i, depth) {
    const b = list[i];
    const def = BLOCKS[b.b];
    const c = el('div', { class: 'bc' + (def && !def.acts ? ' note' : ''), attrs: { draggable: 'true' }, data: { i: String(i), block: b.b } });
    const x = el('button', { class: 'x', text: '×', attrs: { type: 'button', title: 'Remove this effect' } });
    x.addEventListener('click', () => {
      list.splice(i, 1);
      changed();
      draw();
    });
    c.append(el('div', { class: 'bch' }, [el('span', { class: 'grip', text: '⠿', attrs: { 'aria-hidden': 'true' } }), el('b', { text: def ? def.label : `Unknown block “${b.b}”` }), def && !def.acts ? el('small', { text: 'DM note' }) : '', x]));
    for (const fl of (def && def.fields) || []) {
      if (fl.kind === 'blocks') {
        if (!Array.isArray(b[fl.k])) b[fl.k] = [];
        c.append(blockList(b, fl.k, fl.label, depth + 1));
        continue;
      }
      const kind = fl.kind === 'dice' ? 'dice' : fl.kind === 'int' || fl.kind === 'seconds' ? 'int' : fl.kind === 'bool' ? 'bool' : fl.kind === 'text' || fl.kind === 'skill' ? 'text' : 'pick';
      const of = fl.kind === 'dtype' ? opt(['', ...DAMAGE_TYPES]) : fl.kind === 'cond' ? opt(['', ...CONDITIONS]) : fl.kind === 'ability' ? opt(['', ...ABILITIES]) : fl.kind === 'pick' ? opt(fl.of.includes('') ? fl.of : ['', ...fl.of]) : null;
      const node = input(b, fl.k, kind, { of, ph: fl.kind === 'dice' ? '2d6' : fl.kind === 'skill' ? SKILLS.slice(0, 2).join(', ') + '…' : '' }, changed);
      c.append(row(fl.label, node));
    }
    // drag to reorder within the same list
    c.addEventListener('dragstart', (e) => {
      e.stopPropagation();
      e.dataTransfer.setData('text/plain', String(i));
      c.classList.add('drag');
      root.dragList = list;
    });
    c.addEventListener('dragend', () => c.classList.remove('drag'));
    c.addEventListener('dragover', (e) => {
      if (root.dragList === list) e.preventDefault();
    });
    c.addEventListener('drop', (e) => {
      if (root.dragList !== list) return;
      e.preventDefault();
      e.stopPropagation();
      const from = +e.dataTransfer.getData('text/plain');
      if (Number.isNaN(from) || from === i) return;
      const [moved] = list.splice(from, 1);
      list.splice(i, 0, moved);
      changed();
      draw();
    });
    return c;
  }
  draw();
  return root;
}
