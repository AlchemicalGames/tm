// The join card's character sheet upload (TM0.9, a remote player's page): "Upload your D&D Beyond PDF". The PDF is read
// here, in the player's browser (import.js, fetched when a file is chosen); nothing is uploaded anywhere. The character
// goes to the DM once the player has joined. The card's styles live here, not in the lazy part (TM0.8.1's lesson).
const CSS = `#dnJoin{margin:14px 0 0;padding:10px 12px;border:1px dashed #3a4150;border-radius:10px;background:#16181e}
#dnJoin .dnJT{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#dnJoin .dnJT b{font-weight:600}
#dnJoin button{padding:7px 12px}#dnJoin .hint{margin:6px 0 0}
#dnJoin .dnOk{display:flex;align-items:center;gap:8px;margin-top:8px;color:#f3dcab}#dnJoin .dnOk span{color:#9d998c;font-size:13px}
#dnJoin .dnErr{color:#ffb4a8;font-size:13px;margin-top:6px}`;

export function joinCard(DN) {
  const tryAdd = () => {
    const form = document.getElementById('rpForm');
    const join = document.getElementById('rpJoin');
    if (!form || !join) return false;
    if (document.getElementById('dnJoin')) return true;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    const box = document.createElement('div');
    box.id = 'dnJoin';
    box.innerHTML = `<div class="dnJT"><b>Character sheet</b> <small style="color:#9d998c">(optional)</small></div>
<div class="dnJT" style="margin-top:6px"><button type="button" id="dnPdf">Upload D&amp;D Beyond PDF…</button><button type="button" id="dnClear" hidden>Remove</button></div>
<input type="file" id="dnFile" accept="application/pdf,.pdf,application/json,.json" hidden>
<div id="dnRes"></div>
<p class="hint" id="dnHint">On D&amp;D Beyond: open your character, choose <b>Export PDF</b>, download it, then upload it here. Your stats, attacks and spells come with you. You can also fill in a sheet in the game later.</p>`;
    form.insertBefore(box, join);
    const res = box.querySelector('#dnRes');
    const file = box.querySelector('#dnFile');
    const show = (c, err) => {
      res.innerHTML = '';
      box.querySelector('#dnClear').hidden = !c;
      if (err) {
        const e = document.createElement('div');
        e.className = 'dnErr';
        e.textContent = err;
        res.append(e);
      }
      if (!c) return;
      const ok = document.createElement('div');
      ok.className = 'dnOk';
      ok.textContent = '✔ ' + c.nm + ' ';
      const sub = document.createElement('span');
      sub.textContent = [c.cls, 'AC ' + c.ac, 'HP ' + c.hp].filter(Boolean).join(' · ');
      ok.append(sub);
      res.append(ok);
    };
    box.querySelector('#dnPdf').onclick = () => file.click();
    box.querySelector('#dnClear').onclick = () => {
      DN.pending = null;
      show(null);
    };
    file.onchange = async () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      res.textContent = 'Reading…';
      try {
        const { readCharacterFile } = await import('./import.js');
        const c = await readCharacterFile(f);
        DN.pending = c;
        const nm = document.getElementById('rpName');
        if (nm) {
          nm.value = c.nm.slice(0, 24);
          nm.dispatchEvent(new Event('input'));
        }
        show(c);
      } catch (e) {
        DN.pending = null;
        show(null, e && e.message ? e.message : 'That file couldn’t be read.');
      }
    };
    return true;
  };
  if (tryAdd()) return;
  const mo = new MutationObserver(() => {
    if (tryAdd()) mo.disconnect();
  });
  mo.observe(document.body, { childList: true, subtree: true });
}
