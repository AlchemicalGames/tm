// TM1.20.0 (D): the Home button (a house, "Home" tooltip) top left on every DM-side page: the editor and the DM table
// have their own in their toolbars; the Lab, the Bestiary and the Armoury use this one.
import { iconSvg } from './icons.js';

const CSS = '.homeBtn{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;border:1px solid #3a3f4b;background:#1d2027;color:#e9e4d8;text-decoration:none;flex:none}.homeBtn:hover{border-color:#c9a25a;color:#f0d79a}';
/** An <a> to the home page. `href`: the home page's address (boot.js pageHref('index')). */
export function homeButton(href) {
  if (!document.getElementById('homeBtnCss')) {
    const st = document.createElement('style');
    st.id = 'homeBtnCss';
    st.textContent = CSS;
    document.head.append(st);
  }
  const a = document.createElement('a');
  a.className = 'homeBtn';
  a.id = 'homeBtn';
  a.href = href;
  a.title = 'Home';
  a.setAttribute('aria-label', 'Home');
  a.innerHTML = iconSvg('home', 18);
  return a;
}
