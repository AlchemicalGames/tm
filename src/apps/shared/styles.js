// Styles more than one page uses: the fonts (v63 fetched them from Google; TM1 serves them itself) and the map
// library's dialogs (moved from the frozen v63 app unchanged).
import cinzel600 from '../../ui/fonts/cinzel-latin-600-normal.woff2';
import plex400 from '../../ui/fonts/ibm-plex-sans-latin-400-normal.woff2';
import plex500 from '../../ui/fonts/ibm-plex-sans-latin-500-normal.woff2';
import plex600 from '../../ui/fonts/ibm-plex-sans-latin-600-normal.woff2';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
// the build gives each font's address relative to this script (or the whole font, in the single-file build)
const face = (family, weight, file) =>
  `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(${new URL(file, import.meta.url).href}) format('woff2');unicode-range:${LATIN}}`;
export const FONTS = [face('Cinzel', 600, cinzel600), face('IBM Plex Sans', 400, plex400), face('IBM Plex Sans', 500, plex500),
  face('IBM Plex Sans', 600, plex600)].join('\n');

export const V63_LIBRARY_CSS = `#libModal{position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:24px;z-index:40}
#libCard{background:#1a1d24;border:1px solid var(--line,#3a404d);border-radius:12px;padding:18px 18px 14px;width:min(580px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:12px;color:var(--text,#e6e2d6);font-size:14px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#libCard h3{margin:0;font-size:16px;color:#f3dcab}
#libCard h4{margin:0;font-size:11px;text-transform:uppercase;letter-spacing:.09em;color:var(--muted,#9d998c);font-weight:600}
.lib-sec{display:flex;flex-direction:column;gap:8px}
.lib-list{overflow:auto;max-height:48vh;min-height:52px;border:1px solid var(--line,#3a404d);border-radius:8px;background:rgba(0,0,0,.18)}
.lib-row{display:flex;align-items:center;gap:6px;padding-right:8px;border-bottom:1px solid var(--line,#3a404d)}
.lib-row:last-child{border-bottom:0}
.lib-row .lib-th{width:72px;height:45px;margin-left:10px}
.lib-open{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:none!important;border:0!important;border-radius:0!important;padding:9px 12px!important;color:inherit;cursor:pointer}
.lib-open:hover,.lib-open:focus-visible{background:rgba(201,154,75,.13)!important}
.lib-n{font-weight:600;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lib-cur{font-weight:400;color:var(--accent,#c99a4b);font-size:12px;margin-left:6px}
.lib-m{font-size:12px;color:var(--muted,#9d998c);font-variant-numeric:tabular-nums}
.lib-del{padding:4px 9px!important;font-size:12px!important}
.lib-empty{padding:14px;color:var(--muted,#9d998c);font-size:13px;line-height:1.45}
.lib-ask{display:flex;align-items:center;gap:8px;flex:1;padding:8px 12px;font-size:13px}
.lib-ask span{flex:1}
.lib-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lib-grow{flex:1}
.lib-field{display:flex;gap:8px}
.lib-field input{flex:1;min-width:0;background:#11131a;color:inherit;border:1px solid var(--line,#3a404d);border-radius:6px;padding:7px 9px;font:inherit}
.lib-field input:focus-visible{outline:2px solid var(--accent,#c99a4b);outline-offset:1px}
.lib-note{margin:0;font-size:12px;color:var(--muted,#9d998c);line-height:1.45}
.lib-status{margin:0;font-size:13px;color:#f3dcab;min-height:1em}
.lib-status:empty{display:none}
.lib-confirm{background:#2b2416;border:1px solid var(--accent,#c99a4b);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-size:13px}
.lib-sep{height:1px;background:var(--line,#3a404d);margin:2px 0}
.lib-choice{display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border:1px solid var(--line,#3a404d);border-radius:8px;cursor:pointer}
.lib-choice.on{border-color:var(--accent,#c99a4b);background:rgba(201,154,75,.08)}
.lib-choice input{margin-top:3px;accent-color:var(--accent,#c99a4b)}
.lib-choice-t{display:flex;flex-direction:column;gap:2px}
.lib-sub{margin:0 0 4px 30px}
.lib-sub[hidden]{display:none}
.lib-check{display:flex;gap:6px;align-items:center;font-size:13px;flex-wrap:wrap}
.lib-check input{accent-color:var(--accent,#c99a4b)}
.lib-where{text-transform:none;letter-spacing:0}
.lib-pub{max-height:24vh;min-height:0}`;
/** TM1.16.0: the dialogs' buttons on the home page (the editor and the table style their own buttons). */
export const HOME_LIBRARY_CSS = `#libCard{--accent:#c99a4b}
#libCard button{padding:7px 13px;background:#232731;color:inherit;border:1px solid var(--line,#3a404d);border-radius:6px;font:inherit;cursor:pointer}
#libCard button:hover,#libCard button:focus-visible{border-color:var(--accent,#c99a4b)}
#libCard button.primary{background:var(--accent,#c99a4b);color:#1a1d24;border-color:var(--accent,#c99a4b);font-weight:600}
#libCard button:disabled{opacity:.5;cursor:default}`;
