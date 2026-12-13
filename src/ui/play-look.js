// TM1.25.0: the play screens (DM table, players' pages, the Lab's table) in the pages' look (tm-maps
// project-docs/tm1/tm1.25.0-plan.md, mockup mockups/play-look.html). Only the style changes: every menu, bar and panel
// keeps its place, size, items and ids. The table's stylesheet names its colours (--panel, --line, --text, --muted,
// --accent, --accent-ink, --gold2, --goldBg, --btn, --field, --font-body) with today's values on :root, which the TV keeps;
// html.pl (every screen but the TV) gives them the new look's values, and the rules below soften corners, turn tick boxes
// into switches and tabs into chips. Interface size (--ui) is untouched.
//
// Theme colour (gold by default): setTheme() swaps the few values everything gold reads (--accent, --gold2, the tints
// and the text on gold) for one colour. Meaning colours (slot kinds, resource orbs, Action / Bonus / Reaction, bloodied
// red, a player's dice) never read them.

/** Today's values (the TV); the table's :root rule adds these to its own. */
export const PLAY_ROOT = '--gold2:#f3dcab;--goldBg:#3a3222;--btn:#262b34;--field:#11131a;--hov:#2a2f3a;--onlyYou:#d3b6f3';

export const PLAY_CSS = `html.pl{--panel:rgba(14,17,21,.9);--line:rgba(255,255,255,.09);--text:#e9ecef;--muted:#aab3bc;--accent:#e3ad45;--accent-ink:#1a1306;--gold2:#f5c867;--goldBg:rgba(227,173,69,.12);--btn:rgba(255,255,255,.05);--field:rgba(10,12,15,.85);--hov:rgba(227,173,69,.1);--font-body:"Segoe UI",system-ui,sans-serif}
html.pl #bar,html.pl .bmenu,html.pl #gridPanel,html.pl #sndPanel,html.pl .vpanel,html.pl .vpop,html.pl .card,html.pl .hudBar,html.pl .hudPanel,html.pl .plPanel,html.pl #plPop,html.pl #plRollPop,html.pl #dnSheetP,html.pl #dnApply,html.pl .sideP{border-radius:14px;box-shadow:0 12px 34px rgba(0,0,0,.45)}
html.pl #lvPill,html.pl #toolPill{border-radius:12px}
html.pl button.primary{font-weight:600}html.pl button.primary:hover{background:var(--gold2);border-color:var(--gold2)}
html.pl #bar .ib:hover{background:var(--hov);border-color:var(--line)}
html.pl .bmenu .mi svg{color:var(--gold2)}html.pl #bar .bmenu .mi:hover{background:var(--hov)}
html.pl .bmenu .mi.tg::after{content:"";flex:none;width:28px;height:16px;margin-left:8px;box-sizing:border-box;border-radius:999px;border:1px solid var(--line);background:radial-gradient(circle at 7px 50%,#8a939d 4.5px,transparent 5px) #2a2f37}
html.pl .bmenu .mi.tg.on::after,html.pl .bmenu .mi.tg[aria-pressed="true"]::after{border-color:var(--accent);background:radial-gradient(circle at 19px 50%,var(--accent-ink) 4.5px,transparent 5px) var(--accent)}
html.pl .savedLbl.unsaved{color:var(--gold2)}html.pl .savedLbl.unsaved::before{content:"●";font-size:10px}
html.pl #gridPanel h2,html.pl #sndPanel h2,html.pl .vpanel h2,html.pl .sHead{color:var(--gold2);font-weight:600;letter-spacing:.14em;font-size:10.5px}
.sHead{display:block;text-transform:uppercase;margin:12px 0 2px}.sHead:first-child{margin-top:2px}
html.pl .sideP{border-color:var(--line)}html.pl .sideH{border-bottom-color:var(--line)}html.pl .sideH .ic{color:var(--gold2)}
html.pl .sideT{gap:5px;padding:9px 12px;border-bottom:1px solid var(--line)}
html.pl .sideT button{padding:4px 11px;border:1px solid var(--line);border-radius:999px;background:rgba(10,12,15,.55);color:var(--muted);font-weight:600;font-size:12px}
html.pl .sideT button:hover{color:var(--text);border-color:#5a5040}html.pl .sideT button.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
html.pl .sideP input[type=search],html.pl .dnSearch{border:2px solid var(--accent)!important;border-radius:11px!important;background:var(--field)!important;box-shadow:0 6px 18px color-mix(in srgb,var(--accent) 16%,transparent)}
:where(html.pl input[type=checkbox]){appearance:none;-webkit-appearance:none;width:30px;height:17px;margin:0;flex:none;box-sizing:border-box;border-radius:999px;border:1px solid var(--line);background:radial-gradient(circle at 7.5px 50%,#8a939d 5px,transparent 5.5px) #2a2f37;cursor:pointer;vertical-align:middle}
:where(html.pl input[type=checkbox]:checked){border-color:var(--accent);background:radial-gradient(circle at calc(100% - 7.5px) 50%,var(--accent-ink) 5px,transparent 5.5px) var(--accent)}
:where(html.pl input[type=checkbox]:disabled){opacity:.45;cursor:default}
html.pl #dnBar .tab.on{background:linear-gradient(90deg,color-mix(in srgb,var(--c) 20%,transparent),transparent)}
html.pl #dnBar .tab.on::before{top:5px;bottom:5px;border-radius:0 3px 3px 0}
html.pl #dnSlots .aslot{background:rgba(255,255,255,.03);border-color:var(--line);border-radius:8px}
html.pl #dnSlots .aslot:hover,html.pl #dnSlots .aslot:focus-visible{border-color:var(--accent);background:var(--hov)}
html.pl #dnSlots .aslot svg{width:14px;height:14px}
html.pl #dnSlots .aslot span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;text-align:center;font-size:8.4px;line-height:1;max-height:2em;word-break:break-word}
html.pl #plLast .v{font:800 36px/1 var(--font-body);color:var(--gold2)}
#cbBar .cbI .cbBl{position:absolute;right:-2px;top:-2px;width:10px;height:10px;border-radius:50%;background:#e5534b;box-shadow:0 0 0 2px #0e1115;pointer-events:none}
.onlyYou{display:block;margin:2px 0 4px;color:var(--onlyYou);font-size:11.5px;font-weight:600}
.thRow{display:flex;gap:7px;flex-wrap:wrap;margin:6px 0}.thRow button{width:26px;height:26px;border-radius:50%;padding:0;border:2px solid #14110c;box-shadow:0 0 0 1px var(--line);cursor:pointer}
.thRow button.on{box-shadow:0 0 0 2px #14110c,0 0 0 4px var(--gold2)}`;

/** The theme colours a player (or the DM) can pick: key, name, colour. Gold is the default. */
export const THEMES = [['gold', 'Gold', '#e3ad45'], ['amber', 'Amber', '#e8893a'], ['rose', 'Rose', '#e47fa6'], ['red', 'Red', '#e05a4f'],
  ['purple', 'Purple', '#a98af0'], ['blue', 'Blue', '#5aa2f0'], ['teal', 'Teal', '#36bfae'], ['green', 'Green', '#6cc46a'], ['silver', 'Silver', '#b8c2cc']];
export const isTheme = (k) => THEMES.some(([t]) => t === k);

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lighter = (c) => '#' + c.map((v) => Math.round(v + (255 - v) * 0.3).toString(16).padStart(2, '0')).join('');
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** The values one theme colour gives (an empty object for gold: the stylesheet's own). */
export function themeVars(key) {
  const t = THEMES.find(([k]) => k === key);
  if (!t || key === 'gold') return {};
  const c = rgb(t[2]);
  const a = (o) => `rgba(${c.join(',')},${o})`;
  return { '--accent': t[2], '--gold2': lighter(c), '--accent-ink': lum(c) > 0.5 ? '#1a1306' : '#ffffff', '--goldBg': a(0.12), '--hov': a(0.1) };
}

const KEYS = ['--accent', '--gold2', '--accent-ink', '--goldBg', '--hov'];
/** Recolour an element (the whole screen by default) for a theme key; gold or an unknown key puts the stylesheet's back. */
export function setTheme(key, el = document.documentElement) {
  const v = themeVars(key);
  for (const k of KEYS) if (v[k]) el.style.setProperty(k, v[k]);
  else el.style.removeProperty(k);
}

/** The swatches as HTML (data-th on each button) for pages that build their HTML as text (the Sheet). */
export const themeSwatches = (current) => THEMES.map(([k, name, c]) => `<button type="button" data-th="${k}" role="radio" aria-checked="${k === (current || 'gold')}" aria-label="${name}" title="${name}" class="${k === (current || 'gold') ? 'on' : ''}" style="background:${c}"></button>`).join('');
/** The nine swatches as buttons (class thRow), the one picked ringed; pick(key) is called on a click. */
export function themeRow(current, pick) {
  const box = document.createElement('div');
  box.className = 'thRow';
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Theme colour');
  for (const [k, name, c] of THEMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.th = k;
    b.title = name;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-checked', String(k === (current || 'gold')));
    b.className = k === (current || 'gold') ? 'on' : '';
    b.style.background = c;
    b.onclick = () => {
      for (const o of box.children) o.classList.toggle('on', o === b), o.setAttribute('aria-checked', String(o === b));
      pick(k);
    };
    box.append(b);
  }
  return box;
}
