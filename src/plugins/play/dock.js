// TM1.0.5 (item 22): every pop-up that asks the DM (or a player) to decide sits in one dock, centred just above the
// Action bar and its "Acting as" name, a quarter bigger than before, with a stronger gold edge; the newest on top.
// Each pop-up keeps its own box (saves, attack verdicts, opportunity attacks, contests, damage, reactions): dock(el) moves
// that box into the dock (and to its top) when it shows something.
let D = null;
const CSS = `#plDock{position:fixed;left:50%;bottom:calc((var(--hudB,108px) + 64px) * var(--ui,1));transform:translateX(-50%) scale(calc(var(--ui,1) * 1.25));
transform-origin:50% 100%;z-index:33;display:flex;flex-direction:column;align-items:center;gap:8px;width:max-content;
max-height:calc((100vh - (var(--hudB,108px) + 90px) * var(--ui,1)) / (var(--ui,1) * 1.25));overflow-y:auto;pointer-events:none}
#plDock>*{position:static!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;zoom:1!important;margin:0!important;pointer-events:auto;max-width:520px}
#plDock>[hidden],#plDock>:empty{display:none!important}
#plDock .round,#plDock .dnSaveP,#plDock>#dnApply,#plDock>#dnOa,#plDock>#dnConfirm>*,#plDock>#plReveal>*{border:2px solid #e0b25c!important;box-shadow:0 0 0 3px #c99a4b33,0 14px 40px rgba(0,0,0,.6)!important}
body.hudPhone #plDock{bottom:auto;top:60px;transform:translateX(-50%);max-height:calc(100vh - 220px)}`;
/** Put a pop-up's box into the dock, on top. */
export function dock(el) {
  if (!el) return el;
  if (!D) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.append(st);
    D = document.createElement('div');
    D.id = 'plDock';
    document.body.append(D);
  }
  if (D.firstElementChild !== el) D.prepend(el);
  return el;
}
