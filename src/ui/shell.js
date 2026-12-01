// The plain page frame used until each real screen is built: a header, a body, and the warning
// bar that appears whenever something could not be saved.
import { APP_VERSION } from '../core/version.js';
import { clear, el } from './dom.js';

let warningBar = null;

/** Show a warning the user cannot miss. Repeated identical warnings are shown once. */
export function showWarning(message) {
  if (!warningBar) {
    warningBar = el('div', { id: 'warning-bar', class: 'warning-bar', attrs: { role: 'alert' } });
    document.body.prepend(warningBar);
  }
  const already = [...warningBar.children].some((line) => line.textContent === message);
  if (!already) warningBar.append(el('p', { text: message }));
}

/** Build the page frame and return the element the page should fill. */
export function mountShell({ title, subtitle }) {
  document.title = `${title} · Tabletop Map Editor`;
  const main = el('main', { class: 'shell-main' });
  const frame = el('div', { class: 'shell' }, [
    el('header', { class: 'shell-header' }, [
      el('h1', { text: title }),
      el('p', { class: 'shell-subtitle', text: subtitle }),
    ]),
    main,
    el('footer', { class: 'shell-footer' }, [
      el('span', { id: 'app-version', text: APP_VERSION }),
      el('span', { id: 'storage-status', text: 'Checking browser storage…' }),
    ]),
  ]);
  clear(document.body).append(frame);
  if (warningBar) document.body.prepend(warningBar);
  return main;
}

export function setStorageStatus(text) {
  const status = document.getElementById('storage-status');
  if (status) status.textContent = text;
}
