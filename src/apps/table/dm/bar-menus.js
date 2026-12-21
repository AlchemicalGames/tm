
// The DM bar's five menus (Map, View, Game, Tools, Screen) and one side window at a time. The DM table's start hands it
// to screen/toolbar.js, which loads it at the first key or click.

/** Wire it up: $ and wake come from the table (no imports, so this file stays a small leaf of its own). */
export function start($, wake) {
  // the bar is five menus (Map, View, Game, Tools, Screen); one open at a time, and a group's button is lit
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

  /* ---------- one side window at a time ---------- */
  // the table's own panels go inside the one right-hand shell (ui/side-panel.js sideWrap): one width,
  // background and header (icon, title, ×) for all, one open at a time whatever opened it, and the buttons that opened
  // one lit while it's open (the corner's Rules and Settings too, and so the DM options menu).
  const SIDE_CSS = 'body.hudOn #helpCard .keys{grid-template-columns:1fr;gap:3px}body.hudOn #helpCard .keys kbd{margin-top:8px}#helpCard h2:first-of-type{margin-top:0}';
  const sideCss = document.createElement('style');
  sideCss.textContent = SIDE_CSS;
  document.head.append(sideCss);
  const corner = (k) => () => document.querySelector(`#hudBtns [data-p="${k}"]`);
  const SIDES = {
    rulesPanel: ['Rules', 'book', ['rulesBtn', corner('rules')]],
    tokPanel: ['', 'token', ['tokBtn']],
    tplPanel: ['Spell areas', 'aoe', []], // its button is the spell-area tool's switch, lit while placing
    tvPanel: ['Screen settings', 'tv', ['tvBtn', 'screenMenuBtn']],
    gridPanel: ['Settings', 'gear', ['gridSetBtn', corner('set')]], // gridSetBtn: out of sight, still lit (the browser tests check it)
    sndPanel: ['Settings', 'gear', ['sndBtn', corner('set')]],
    helpCard: ['Controls', 'help', ['helpBtn']],
  };
  import('../../../ui/side-panel.js').then((S) => {
    for (const [id, [title, icon, bs]] of Object.entries(SIDES)) {
      if (!$(id)) continue;
      const btns = () => bs.map((b) => (typeof b === 'function' ? b() : $(b)));
      S.sideWrap($(id), { title, icon, btns });
    }
  });
}
