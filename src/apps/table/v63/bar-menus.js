// TM1.0.8.1: the DM bar's five menus (Map, View, Game, Tools, Screen) and one side window at a time. Loaded by
// bar-104.js on the DM's screen only.

/** Wire it up: $ and wake come from the table (no imports, so this file stays a small leaf of its own). */
export function start($, wake) {
  // TM1.0.8.1: the bar is five menus (Map, View, Game, Tools, Screen); one open at a time, and a group's button is lit
  // while anything inside it is on (the grid, the ruler, an open panel…)
  const MENUS = [...document.querySelectorAll('#bar .mapM')].map((box) => ({ box, btn: box.querySelector(':scope>button'), menu: box.querySelector('[role="menu"]') }));
  function showMenu(m, on) {
    if (on) for (const o of MENUS) if (o !== m && !o.menu.hidden) showMenu(o, false); // opening one closes the others
    m.menu.hidden = !on;
    m.btn.setAttribute('aria-expanded', on);
    m.btn.classList.toggle('lit', on);
    if (on) wake();
  }
  const litSync = () => {
    for (const m of MENUS) if (m.btn.classList.contains('gmb')) m.btn.classList.toggle('has', !!m.menu.querySelector('.mi.on,.mi[aria-pressed="true"]'));
  };
  for (const m of MENUS) {
    m.btn.onclick = () => showMenu(m, m.menu.hidden);
    m.menu.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      // Reset asks for a second click: the menu stays open for it
      setTimeout(() => {
        if (!(b.id === 'resetBtn' && b.classList.contains('armed'))) showMenu(m, false);
      }, 0);
    });
    new MutationObserver(litSync).observe(m.menu, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed'] });
  }
  litSync();
  addEventListener('pointerdown', (e) => {
    for (const m of MENUS) if (!m.menu.hidden && !m.box.contains(e.target)) showMenu(m, false);
  }, true);
  addEventListener('keydown', (e) => {
    const m = MENUS.find((o) => !o.menu.hidden);
    if (e.key === 'Escape' && m) {
      showMenu(m, false);
      e.stopImmediatePropagation();
    }
  }, true);

  /* ---------- TM1.0.8.1: one side window at a time ---------- */
  // Whichever opens (from the bar, the corner buttons or a key), the others close. With remote play on, the table's own
  // panels and Controls sit where the Game log does: from the top row to just above the corner buttons.
  const SIDE_CSS = `body.hudOn .vpanel,body.hudOn #gridPanel,body.hudOn #sndPanel,body.hudOn #helpCard{position:fixed!important;right:12px!important;left:auto!important;top:var(--hudTop)!important;bottom:calc(var(--hudB) + 20px)!important;width:340px!important;max-height:none!important;z-index:16;zoom:var(--ui,1);box-sizing:border-box}
  body.hudOn #helpCard{transform:none!important;padding:14px 16px;border-radius:12px}body.hudOn #helpCard .keys{grid-template-columns:1fr;gap:3px}body.hudOn #helpCard .keys kbd{margin-top:8px}`;
  const sideCss = document.createElement('style');
  sideCss.textContent = SIDE_CSS;
  document.head.append(sideCss);
  const vis = (e) => !!(e && !e.hidden && e.isConnected);
  // a panel closes by hiding it (its button toggles, a moment later, so two closes at once would open it again)
  const off = (id, btn) => () => {
    $(id).hidden = true;
    $(btn).classList.remove('on');
    $(btn).setAttribute('aria-expanded', 'false');
  };
  const hudClose = () => dispatchEvent(new Event('tm1:hudclose')); // the corner buttons' panels (the play plug-in)
  const SIDES = {
    rulesPanel: off('rulesPanel', 'rulesBtn'),
    tokPanel: off('tokPanel', 'tokBtn'),
    tplPanel: off('tplPanel', 'tplBtn'),
    tvPanel: off('tvPanel', 'tvBtn'),
    gridPanel: off('gridPanel', 'gridSetBtn'),
    sndPanel: off('sndPanel', 'sndBtn'),
    helpCard: off('helpCard', 'helpBtn'),
    plLog: hudClose,
    hudTools: hudClose,
    dnSheetP: hudClose,
  };
  let openSides = new Set(Object.keys(SIDES).filter((id) => vis($(id)))); // open before this loaded
  let queued = false;
  function sideCheck() {
    queued = false;
    const now = Object.keys(SIDES).filter((id) => vis($(id)));
    const fresh = now.filter((id) => !openSides.has(id));
    openSides = new Set(now);
    if (!fresh.length || now.length < 2) return;
    const keep = fresh[fresh.length - 1];
    for (const id of now) if (id !== keep && !(SIDES[id] === hudClose && SIDES[keep] === hudClose)) SIDES[id]();
    openSides = new Set([keep]);
  }
  new MutationObserver(() => {
    if (!queued) (queued = true), queueMicrotask(sideCheck);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
}
