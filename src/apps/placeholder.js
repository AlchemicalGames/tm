// Pages that exist so the site structure, build and deploy can be tested, before their screens are built.
import { MILESTONE } from '../core/version.js';
import { el } from '../ui/dom.js';
import { mountShell } from '../ui/shell.js';
import { bootPage, pageHref } from './boot.js';

export async function mountPlaceholder({ role, title, arrives, description }) {
  const main = mountShell({ title, subtitle: `Arrives in ${arrives}` });
  main.append(
    el('p', { text: description }),
    el('p', { class: 'note', text: `This build is the "${MILESTONE}" milestone: the map editor works, this screen is not built yet. `
      + 'The current app is unchanged and still the one to use for sessions.' }),
    el('p', {}, [el('a', { text: '← Start page', attrs: { href: pageHref('index') } }), ' · ',
      el('a', { text: 'Map editor', attrs: { href: pageHref('editor') }, data: { page: 'editor' } })]),
  );
  return bootPage(role);
}
