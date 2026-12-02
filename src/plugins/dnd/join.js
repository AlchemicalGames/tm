// The join card's "D&D Beyond character" choice (TM0.9; TM0.9.1: the first step of the card, and the PDF's link from
// D&D Beyond's Export PDF works as well as the downloaded file). The PDF is read here, in the player's browser
// (import.js, fetched when needed); nothing is uploaded anywhere. The character goes to the DM once the player has
// joined. The card's styles live here, not in the lazy part (TM0.8.1's lesson).
import { TABLE } from '../table-api.js';

const CSS = `#rpWhoDdb{margin:0 0 4px;padding:10px 12px;border:1px dashed #3a4150;border-radius:10px;background:#16181e}
#rpWhoDdb ol{margin:4px 0 10px;padding-left:20px;font-size:13.5px;line-height:1.5}#rpWhoDdb ol b{color:#f3dcab}
#rpWhoDdb .dnRow{display:flex;gap:6px;align-items:center}#rpWhoDdb .dnRow input{flex:1;min-width:0;font-size:13px}
#rpWhoDdb button{padding:8px 12px}#rpWhoDdb .or{font-size:12.5px;color:#9d998c;margin:10px 0 6px}
#rpWhoDdb .dnOk{display:flex;align-items:center;gap:8px;margin-top:10px;color:#f3dcab;flex-wrap:wrap}#rpWhoDdb .dnOk span{color:#9d998c;font-size:13px}
#rpWhoDdb .dnErr{color:#ffb4a8;font-size:13px;margin-top:8px}#rpWhoDdb .dnErr a{color:#f3dcab}`;

/** A D&D Beyond "Export PDF" link (with or without https://), or null. */
export function ddbPdfLink(text) {
  const t = String(text || '').trim().replace(/^(https?:\/\/)?/i, 'https://');
  return /^https:\/\/(www\.)?dndbeyond\.com\/sheet-pdfs\/[^\s?#]+\.pdf$/i.test(t) ? t.replace('https://dndbeyond', 'https://www.dndbeyond') : null;
}

export function joinCard(DN) {
  const tryAdd = () => {
    const box = document.getElementById('rpWhoDdb');
    if (!box) return false;
    if (box.dataset.ready) return true;
    box.dataset.ready = '1';
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    box.innerHTML = `<ol><li>On D&amp;D Beyond, open your character.</li><li>Click <b>MANAGE</b> next to your character’s name.</li>
<li>Choose <b>Export to PDF</b>.</li><li>Click the link it shows to <b>copy</b> it, then paste it here.</li></ol>
<div class="dnRow"><input type="text" id="dnLink" placeholder="www.dndbeyond.com/sheet-pdfs/…pdf" aria-label="Your character's PDF link" autocomplete="off" spellcheck="false"><button type="button" class="primary" id="dnLoad">Load</button></div>
<div class="or">Or download the PDF (Click to Download) and upload it:</div>
<div class="dnRow"><button type="button" id="dnPdf">Upload PDF…</button></div>
<input type="file" id="dnFile" accept="application/pdf,.pdf,application/json,.json" hidden>
<div id="dnRes"></div>`;
    const res = box.querySelector('#dnRes');
    const file = box.querySelector('#dnFile');
    const link = box.querySelector('#dnLink');
    const ready = (on) => {
      if (TABLE.RPS) TABLE.RPS.ddbReady = on;
      for (const id of ['rpNameBox', 'rpLook']) document.getElementById(id).hidden = !on;
    };
    const show = (c, err, href) => {
      res.innerHTML = '';
      if (err) {
        const e = document.createElement('div');
        e.className = 'dnErr';
        e.textContent = err + ' ';
        if (href) {
          const a = document.createElement('a');
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = 'Open the PDF link';
          e.append(a, document.createTextNode(', save the file, then use Upload PDF.'));
        }
        res.append(e);
      }
      ready(!!c);
      if (!c) return;
      const ok = document.createElement('div');
      ok.className = 'dnOk';
      ok.textContent = '✔ ' + c.nm + ' ';
      const sub = document.createElement('span');
      sub.textContent = [c.cls, 'AC ' + c.ac, 'HP ' + c.hp].filter(Boolean).join(' · ');
      ok.append(sub);
      res.append(ok);
      const nm = document.getElementById('rpName');
      if (nm) {
        nm.value = c.nm.slice(0, 24);
        nm.dispatchEvent(new Event('input'));
      }
    };
    const got = (c) => {
      DN.pending = c;
      show(c);
    };
    box.querySelector('#dnPdf').onclick = () => file.click();
    file.onchange = async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      res.textContent = 'Reading…';
      try {
        const { readCharacterFile } = await import('./import.js');
        got(await readCharacterFile(f));
      } catch (e) {
        DN.pending = null;
        show(null, e && e.message ? e.message : 'That file couldn’t be read.');
      }
    };
    const load = async () => {
      const url = ddbPdfLink(link.value);
      if (!url) {
        show(null, 'That doesn’t look like a D&D Beyond PDF link (it should have /sheet-pdfs/ in it and end in .pdf).');
        return;
      }
      res.textContent = 'Loading your character…';
      let bytes;
      try {
        // a fresh copy each time (D&D Beyond can hand out an older PDF otherwise)
        const r = await fetch(url + '?t=' + Date.now(), { mode: 'cors', credentials: 'omit' });
        if (!r.ok) throw new Error(r.status === 404 ? 'missing' : 'http');
        bytes = await r.arrayBuffer();
      } catch (e) {
        DN.pending = null;
        show(null, e && e.message === 'missing' ? 'D&D Beyond says that PDF isn’t there. Export it again and copy the new link.' : 'Your browser wasn’t allowed to read that link from here.', url);
        return;
      }
      try {
        const { readCharacterBytes } = await import('./import.js');
        got(await readCharacterBytes(bytes));
      } catch (e) {
        DN.pending = null;
        show(null, e && e.message ? e.message : 'That PDF couldn’t be read.', url);
      }
    };
    box.querySelector('#dnLoad').onclick = load;
    link.onkeydown = (e) => {
      if (e.key === 'Enter') load();
    };
    link.onpaste = () => setTimeout(load, 0);
    // choosing "Just a name" or a saved character: no D&D Beyond sheet goes with them
    document.addEventListener('rp:who', (e) => {
      if (e.detail === 'name' || e.detail === 'saved') DN.pending = null;
      if (e.detail === 'ddb') ready(!!DN.pending);
    });
    return true;
  };
  if (tryAdd()) return;
  const mo = new MutationObserver(() => {
    if (tryAdd()) mo.disconnect();
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
