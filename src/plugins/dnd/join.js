// The join card's "D&D Beyond character" choice (TM0.9; TM0.9.1: the first step of the card; TM1.0: upload only — the
// PDF's link was dropped because D&D Beyond doesn't let other sites read it). The PDF is read here, in the player's browser
// (import.js, fetched when needed); nothing is uploaded anywhere. The character goes to the DM once the player has
// joined. The card's styles live here, not in the lazy part (TM0.8.1's lesson).
import { TABLE } from '../table-api.js';

const CSS = `#rpWhoDdb{margin:0 0 4px;padding:10px 12px;border:1px dashed var(--line);border-radius:10px;background:#16181e}
#rpWhoDdb ol{margin:4px 0 10px;padding-left:20px;font-size:13.5px;line-height:1.5}#rpWhoDdb ol b{color:var(--gold2)}
#rpWhoDdb .dnRow{display:flex;gap:6px;align-items:center}
#rpWhoDdb button{padding:8px 12px}
#rpWhoDdb .dnOk{display:flex;align-items:center;gap:8px;margin-top:10px;color:var(--gold2);flex-wrap:wrap}#rpWhoDdb .dnOk span{color:var(--muted);font-size:13px}
#rpWhoDdb .dnErr{color:#ffb4a8;font-size:13px;margin-top:8px}`;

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
<li>Choose <b>Export to PDF</b>, then <b>download</b> the file.</li><li>Upload it here.</li></ol>
<div class="dnRow"><button type="button" id="dnPdf">Upload PDF…</button></div>
<input type="file" id="dnFile" accept="application/pdf,.pdf,application/json,.json" hidden>
<div id="dnRes"></div>`;
    const res = box.querySelector('#dnRes');
    const file = box.querySelector('#dnFile');
    const ready = (on) => {
      if (TABLE.RPS) TABLE.RPS.ddbReady = on;
      for (const id of ['rpNameBox', 'rpLook']) document.getElementById(id).hidden = !on;
    };
    const show = (c, err) => {
      res.innerHTML = '';
      if (err) {
        const e = document.createElement('div');
        e.className = 'dnErr';
        e.textContent = err;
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
        const { readCharacterFile, askOverwrite } = await import('./import.js');
        const c = await readCharacterFile(f);
        res.textContent = '';
        // TM1.18.0 (C1): the DM already has a character with this name: a level-up keeps its items
        if ((TABLE.RPS && TABLE.RPS.roster || []).some((q) => String(q.nm).toLowerCase() === c.nm.toLowerCase()) && !(await askOverwrite(res, c.nm))) return show(null);
        got(c);
      } catch (e) {
        DN.pending = null;
        show(null, e && e.message ? e.message : 'That file couldn’t be read.');
      }
    };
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
