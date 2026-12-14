// one look for the Rules, Armoury, Bestiary, The Lab and Custom abilities pages, in line with the home page
// (tm-maps project-docs/tm1/tm1.24.0-plan.md, mockup mockups/pages-look.html): the home page's colours and gold, a
// picture behind a darker veil, see-through "glass" panels, chips, a gold search box, and the home page's 4K unit (--u:
// 1px at 1080p, 2px at 4K). Class names start with "lk" so they never meet the table's own.
import { homeScale } from './ui-scale.js';
import CAMP_PICTURE from './pictures/camp-bg.webp';

// Each page asks for its picture by name; all use the camp picture for now (Hugh may give pages their own later: one
// picture file and one line here).
const PICTURES = { rules: CAMP_PICTURE, armoury: CAMP_PICTURE, bestiary: CAMP_PICTURE, lab: CAMP_PICTURE, custom: CAMP_PICTURE };
/** The picture behind a page (a file the browser caches: the same one the home page shows). */
export const pagePicture = (name) => new URL(PICTURES[name] || CAMP_PICTURE, import.meta.url).href;

export const LOOK_CSS = `
html.look{--u:calc(var(--homeUi,1) * 1px);--gold:#e3ad45;--gold2:#f5c867;--ink:#e9ecef;--dim:#aab3bc;--dim2:#8a939d;--hline:rgba(255,255,255,.09);--gline:rgba(227,173,69,.22);--glass:rgba(14,17,21,.76);--lkRed:#f0a08c;--lkBlue:#9cc8f3;--lkPurple:#d3b6f3;--lkGreen:#a9dca5;background:#1d2a14 var(--look-picture) center/cover no-repeat fixed;color-scheme:dark}
html.look body{background:none;margin:0;min-height:100vh;color:var(--ink);font:calc(15*var(--u))/1.4 "Segoe UI",system-ui,sans-serif}
html.look body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background:linear-gradient(180deg,rgba(6,7,9,.5) 0,rgba(6,7,9,.8) calc(300*var(--u)),rgba(6,7,9,.9) 100%),linear-gradient(90deg,rgba(6,7,9,.55),rgba(6,7,9,0) 30%,rgba(6,7,9,0) 70%,rgba(6,7,9,.55))}
html.look.lkApp body::before{background:linear-gradient(90deg,rgba(6,7,9,.86),rgba(6,7,9,.62) 50%,rgba(6,7,9,.86))}
html.look body>*{position:relative;z-index:1}
html.look .ic,html.look svg.ic{flex:none}
.lkTop{position:sticky;top:0;z-index:20!important;display:flex;align-items:center;gap:calc(22*var(--u));padding:calc(12*var(--u)) 4vw;background:linear-gradient(180deg,rgba(6,7,9,.88),rgba(6,7,9,0))}
html.lkApp .lkTop{position:relative;background:rgba(8,10,12,.8);border-bottom:1px solid var(--gline);padding:calc(8*var(--u)) calc(16*var(--u))}
html.lkBlur.lkApp .lkTop,html.lkBlur .lkGlass{backdrop-filter:blur(6px)}
html.look:not(.lkBlur){--glass:rgba(14,17,21,.9)}
.lkTop .homeBtn{display:grid;place-items:center;width:calc(36*var(--u));height:calc(36*var(--u));border-radius:calc(10*var(--u));border:1px solid #5a5040;background:rgba(10,12,15,.6);color:var(--gold2)}
.lkTop .homeBtn:hover,.lkTop .homeBtn:focus-visible{border-color:var(--gold);color:var(--gold2)}
.lkTop .homeBtn svg{width:calc(18*var(--u));height:calc(18*var(--u))}
.lkBrand{font-weight:700;font-size:calc(18*var(--u));letter-spacing:-.01em;white-space:nowrap}.lkBrand em{font-style:normal;color:var(--gold2)}
.lkNav{display:flex;gap:calc(4*var(--u));margin-left:auto;flex-wrap:wrap;justify-content:flex-end}
.lkNav a{display:flex;align-items:center;gap:calc(7*var(--u));padding:calc(7*var(--u)) calc(12*var(--u));border-radius:calc(10*var(--u));color:var(--dim);font-weight:600;font-size:calc(14*var(--u));border:1px solid transparent;text-decoration:none;white-space:nowrap}
.lkNav a svg{width:calc(17*var(--u));height:calc(17*var(--u))}
.lkNav a:hover,.lkNav a:focus-visible{color:var(--ink);border-color:var(--hline)}
.lkNav a.on{color:var(--gold2);background:rgba(227,173,69,.1);border-color:var(--gline)}
.lkWrap{padding:0 4vw calc(50*var(--u));max-width:calc(1760*var(--u));margin:0 auto;box-sizing:border-box}
.lkHead{display:flex;align-items:flex-end;flex-wrap:wrap;gap:calc(14*var(--u)) calc(30*var(--u));padding:calc(40*var(--u)) 0 calc(24*var(--u))}
.lkHead h1{margin:0;font-size:calc(62*var(--u));line-height:1;letter-spacing:-.02em;text-shadow:0 2px 14px rgba(0,0,0,.6)}
.lkHead h1 em{font-style:normal;color:var(--gold2)}
.lkHead p{margin:calc(10*var(--u)) 0 0;color:var(--dim);font-size:calc(19*var(--u))}
.lkHead .lkSrc{display:block;margin-top:calc(6*var(--u));font-size:calc(12.5*var(--u));color:var(--dim2)}
.lkHead .lkActs{margin-left:auto;display:flex;flex-wrap:wrap;gap:calc(10*var(--u))}
.lkGlass{background:var(--glass);border:1px solid var(--hline);border-radius:calc(16*var(--u));box-sizing:border-box}
.lkKicker{display:block;font-size:calc(12*var(--u));text-transform:uppercase;letter-spacing:.14em;color:var(--dim);margin:0 0 calc(8*var(--u))}
.lkKicker.gold{color:var(--gold2)}
.lkBtn{display:inline-flex;align-items:center;gap:calc(8*var(--u));background:rgba(10,12,15,.6);border:1px solid #5a5040;border-radius:calc(10*var(--u));padding:calc(9*var(--u)) calc(16*var(--u));font:inherit;font-weight:600;font-size:calc(14.5*var(--u));color:var(--ink);cursor:pointer;white-space:nowrap;text-decoration:none}
.lkBtn:hover,.lkBtn:focus-visible{border-color:var(--gold)}.lkBtn svg{color:var(--gold2)}
.lkBtn.gold{background:var(--gold);border-color:var(--gold);color:#1a1306}.lkBtn.gold svg{color:#1a1306}.lkBtn.gold:hover{background:var(--gold2)}
.lkBtn:disabled{opacity:.45;cursor:default}
.lkSearch{display:flex;align-items:center;gap:calc(12*var(--u));border:calc(2*var(--u)) solid var(--gold);border-radius:calc(14*var(--u));background:rgba(10,12,15,.85);padding:0 calc(18*var(--u));box-shadow:0 calc(10*var(--u)) calc(30*var(--u)) rgba(227,173,69,.18);box-sizing:border-box}
.lkSearch>svg{color:var(--gold2);width:calc(22*var(--u));height:calc(22*var(--u))}
.lkSearch input{flex:1;min-width:0;background:none!important;border:0!important;outline:0;padding:calc(14*var(--u)) 0!important;margin:0!important;font:inherit;font-size:calc(18*var(--u))!important;color:var(--ink)}
.lkSearch kbd{font:600 calc(11*var(--u)) "Segoe UI",system-ui;color:var(--dim);border:1px solid #3a404d;border-radius:5px;padding:0 6px}
.lkChip{display:inline-flex;align-items:center;gap:calc(7*var(--u));padding:calc(7*var(--u)) calc(14*var(--u));border-radius:999px;border:1px solid var(--hline);background:rgba(10,12,15,.55);color:var(--dim);font:inherit;font-weight:600;font-size:calc(13.5*var(--u));cursor:pointer;white-space:nowrap}
.lkChip:hover{color:var(--ink);border-color:#5a5040}.lkChip svg{color:var(--gold2)}
.lkChip.on{background:var(--gold);border-color:var(--gold);color:#1a1306}.lkChip.on svg{color:#1a1306}
.lkChip:disabled{opacity:.4;cursor:default}
.lkSel{background:rgba(10,12,15,.6);border:1px solid var(--hline);border-radius:calc(9*var(--u));padding:calc(7*var(--u)) calc(10*var(--u));font:inherit;font-size:calc(13.5*var(--u));color:var(--ink)}
.lkSel option{background:#15181d}
.lkPill{display:inline-block;font-size:calc(11.5*var(--u));font-weight:600;padding:calc(1*var(--u)) calc(8*var(--u));border-radius:999px;border:1px solid var(--hline);color:var(--dim)}
.lkNote{display:flex;gap:calc(12*var(--u));padding:calc(12*var(--u)) calc(14*var(--u));border-radius:calc(12*var(--u));background:rgba(227,173,69,.08);border:1px solid var(--gline);color:#e6dcc4;font-size:calc(14*var(--u));margin:calc(8*var(--u)) 0 calc(14*var(--u))}
.lkNote>svg{color:var(--gold2);margin-top:2px;width:calc(18*var(--u));height:calc(18*var(--u))}
.lkScroll{overflow:auto;scrollbar-width:thin;scrollbar-color:#4a4434 transparent}
.lkSplit{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:calc(22*var(--u));align-items:start}
.lkReader{position:sticky;top:calc(70*var(--u));padding:calc(26*var(--u)) calc(30*var(--u));max-height:calc(100vh - 90*var(--u))}
@media (max-width:1100px){.lkNav a span{display:none}.lkSplit{grid-template-columns:1fr}.lkReader{position:static;max-height:none}}
@media (max-width:700px){.lkHead h1{font-size:44px}.lkHead .lkActs{margin-left:0}.lkBrand{display:none}.lkTop{gap:10px}}`;

/** Put the look on this page: the picture (by page name), the CSS once, and the 4K unit kept up to date. app: a
 * whole-screen tool (the Lab, Custom abilities) with a darker veil. */
/** The pages that keep the glass blur (the play screens, editor and Lab go without: it slows drawing). */
export const BLUR = ['rules', 'armoury', 'bestiary'];
export function pageLook(name, { app = false } = {}) {
  const root = document.documentElement;
  root.classList.add('look');
  root.classList.toggle('lkApp', app);
  root.classList.toggle('lkBlur', BLUR.includes(name)); // glass blur only on these pages: it costs frames elsewhere
  root.style.setProperty('--look-picture', `url("${pagePicture(name)}")`);
  if (!document.getElementById('lookCss')) {
    const st = document.createElement('style');
    st.id = 'lookCss';
    st.textContent = LOOK_CSS;
    document.head.append(st);
  }
  const fit = () => root.style.setProperty('--homeUi', homeScale(innerWidth, innerHeight));
  fit();
  addEventListener('resize', fit);
}
