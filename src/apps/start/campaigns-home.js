// TM1.22.0 (C): the home page's campaign parts, loaded after the page shows: Host as DM's picker (the campaigns, most
// recent first, each with Carry on and New map, and + New campaign) and the Your campaigns row (the last 3 played, each
// with Continue, New map and All campaigns →). They replace TM1.21.0's single Continue card.
import { el } from '../../ui/dom.js';
import { iconSvg } from '../../ui/icons.js';
import { createStore, setAskWhere } from '../../library/store.js';
import { listCampaigns } from '../../rules/campaign.js';
import { pageHref } from '../boot.js';
import { agoText } from './continue.js';
import { ASK_CSS, askBox, askWhereFor, campSettings, carryOnOf, host, newMap } from '../shared/campaign-host.js';

const CSS = `${ASK_CSS}
.campRow .card-row{grid-template-columns:repeat(auto-fill,minmax(270px,1fr))}
.campCard{display:flex;flex-direction:column;gap:6px}.campCard h2{display:flex;align-items:center;gap:8px}
.campCard .cpWhen{font-size:.82rem;color:#b4bccb}.campCard .cpActs{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto}
.campPick{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:40}
.campPickBox{background:#1e2229;border:1px solid #3a404d;border-radius:14px;padding:16px 18px;width:min(560px,92vw);max-height:80vh;overflow:auto;zoom:var(--homeUi,1)}
.campPickBox h2{margin:0 0 10px;display:flex;align-items:center;gap:8px}
.cpLine{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #2e333d}.cpLine:last-child{border:0}
.cpLine .cpTxt{flex:1;min-width:0;display:flex;flex-direction:column}.cpLine small{color:#9aa3b2}
.cpIc{color:#f3dcab;flex:none;display:inline-flex}`;

let store = null;
const getStore = () => (store ||= (() => {
  const s = createStore({ settings: campSettings });
  setAskWhere(askWhereFor(s));
  return s;
})());
const icon = (name, size = 18) => {
  const span = el('span', { class: 'cpIc', attrs: { 'aria-hidden': 'true' } });
  span.innerHTML = iconSvg(name, size);
  return span;
};
const btn = (text, ic, title, on, primary = false) => {
  const b = el('button', { class: 'cpBtn' + (primary ? ' primary' : ''), attrs: { type: 'button', title }, on: { click: on } });
  if (ic) b.innerHTML = iconSvg(ic, 14);
  b.append(text);
  return b;
};
const when = (e) => [e.played ? 'Last played ' + agoText(e.played) : 'Not played yet', e.map].filter(Boolean).join(' · ');
const newMapOf = (e) => () => newMap(getStore(), e, (text) => askBox(text, 'Leave and start a new map')).catch((err) => console.error(err));

let styled = false;
function style() {
  if (styled) return;
  styled = true;
  document.head.append(el('style', { text: CSS }));
}

/** Host as DM: the picker (no campaigns yet: the new-campaign form on the Campaigns page). */
export async function openPicker() {
  style();
  let L = [];
  try {
    L = (await listCampaigns(getStore())).filter((e) => !e.archived);
  } catch (e) {
    console.error('campaigns', e);
  }
  if (!L.length) return void (location.href = pageHref('campaigns') + '#new');
  campSettings.set('has-campaigns', 1); // the home page shows Your campaigns from now on
  const wrap = el('div', { class: 'campPick', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Host as DM' } });
  const close = () => {
    wrap.remove();
    removeEventListener('keydown', esc);
  };
  const esc = (e) => e.key === 'Escape' && close();
  addEventListener('keydown', esc);
  wrap.addEventListener('click', (e) => e.target === wrap && close());
  const box = el('div', { class: 'campPickBox' }, [el('h2', {}, [icon('swords', 20), 'Host as DM: which campaign?'])]);
  for (const e of L)
    box.append(el('div', { class: 'cpLine', data: { camp: e.id } }, [icon(e.ic, 22), el('div', { class: 'cpTxt' }, [el('b', { text: e.nm }), el('small', { text: when(e) })]),
      btn('New map', 'map', 'Start another map with this campaign (asks first if a map is in progress)', newMapOf(e)),
      btn(e.map ? 'Carry on' : 'Host', 'play', e.map ? `Carry on with ${e.map}, as it was left` : 'Open the table to pick a map', () => host(e), true)]));
  box.append(el('div', { class: 'cpLine' }, [btn('New campaign', 'plus', 'Make a new campaign, then host it', () => (location.href = pageHref('campaigns') + '#new')),
    el('span', { attrs: { style: 'flex:1' } }), el('a', { class: 'cpBtn', text: 'All campaigns →', attrs: { href: pageHref('campaigns') } })]));
  wrap.append(box);
  document.body.append(wrap);
  box.querySelector('.cpBtn.primary').focus();
}

/** Your campaigns: the last 3 played (nothing shows until there is one). */
export async function fillRow(section) {
  style();
  const L = await listCampaigns(getStore()).then((x) => x.filter((e) => !e.archived).slice(0, 3)).catch(() => []);
  if (!L.length) return;
  const row = section.querySelector('.card-row');
  for (const e of L) {
    const pick = carryOnOf(e);
    row.append(el('div', { class: 'card campCard', data: { camp: e.id } }, [
      el('h2', {}, [icon(e.ic, 24), e.nm]),
      el('p', { text: e.party.length ? e.party.join(', ') : 'No party yet' }),
      el('span', { class: 'cpWhen', text: when(e) }),
      el('div', { class: 'cpActs' }, [
        ...(pick ? [btn('Continue', 'play', pick.tip, () => host(e), true)] : [btn('Host', 'play', 'Open the table to pick a map', () => host(e), true)]),
        btn('New map', 'map', 'Start another map (asks first if a map is in progress)', newMapOf(e)),
      ]),
    ]));
  }
  row.append(el('a', { class: 'card', attrs: { href: pageHref('campaigns') }, data: { page: 'campaigns' } }, [icon('book', 28), el('h2', { text: 'All campaigns →' }), el('p', { text: 'Make, copy, export and archive your campaigns' })]));
  section.hidden = false;
}
