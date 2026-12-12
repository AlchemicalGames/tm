// TM1.22.0 (C): the home page's campaign parts, loaded after the page shows: Host as DM's picker (the campaigns, most
// recent first, each with Carry on and New map, and + New campaign) and the Your campaigns row (the last 3 played, each
// with Continue, New map and All campaigns →). They replace TM1.21.0's single Continue card.
import { el } from '../../ui/dom.js';
import { iconSvg } from '../../ui/icons.js';
import { createStore, setAskWhere } from '../../library/store.js';
import { listCampaigns } from '../../rules/campaign.js';
import { pageHref } from '../boot.js';
import { agoText } from './continue.js';
import { mapIdByName, mapThumb } from '../shared/map-thumb.js';
import { ASK_CSS, askBox, askWhereFor, campSettings, carryOnOf, host, newMap } from '../shared/campaign-host.js';

const CSS = `${ASK_CSS}
.campPick{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:40}
.campPickBox{background:#1e2229;border:1px solid #3a404d;border-radius:14px;padding:16px 18px;width:min(560px,92vw);max-height:80vh;overflow:auto;zoom:var(--homeUi,1)}
.campPickBox h2{margin:0 0 10px;display:flex;align-items:center;gap:8px}
.cpLine{display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid #2e333d}.cpLine:last-child{border:0}
.cpLine .cpTxt{flex:1;min-width:0;display:flex;flex-direction:column}.cpLine .cpTxt b{display:flex;align-items:center;gap:6px}.cpLine small{color:#9aa3b2}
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
// TM1.23.0 (B): the campaign's map's picture (by id; campaigns saved before 1.23.0 know their map only by name)
let byName = null;
const picOf = (e, cls = '') => mapThumb(getStore(), e.mid, cls, () => (e.map ? (byName ||= mapIdByName(getStore()))(e.map) : null));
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
    box.append(el('div', { class: 'cpLine', data: { camp: e.id } }, [picOf(e), el('div', { class: 'cpTxt' }, [el('b', {}, [icon(e.ic, 16), e.nm]), el('small', { text: when(e) })]),
      btn('New map', 'map', 'Start another map with this campaign (asks first if a map is in progress)', newMapOf(e)),
      btn(e.map ? 'Carry on' : 'Host', 'play', e.map ? `Carry on with ${e.map}, as it was left` : 'Open the table to pick a map', () => host(e), true)]));
  box.append(el('div', { class: 'cpLine' }, [btn('New campaign', 'plus', 'Make a new campaign, then host it', () => (location.href = pageHref('campaigns') + '#new')),
    el('span', { attrs: { style: 'flex:1' } }), el('a', { class: 'cpBtn', text: 'All campaigns →', attrs: { href: pageHref('campaigns') } })]));
  wrap.append(box);
  document.body.append(wrap);
  box.querySelector('.cpBtn.primary').focus();
}

/** "Session 7 · Gravewatch Hollow · 2 days ago" */
const cardLine = (e) => [e.ns ? 'Session ' + e.ns : '', e.map, e.played ? agoText(e.played) : 'Not played yet'].filter(Boolean).join(' · ');

/**
 * TM1.23.0 (A): Your campaigns as cards, the last 3 played, all the same size: the map's picture, the name, the session,
 * map and when, and Continue (the newest's in yellow). Resolves to how many were shown (0: the page shows Start a campaign).
 */
export async function fillCards(box) {
  style();
  const L = await listCampaigns(getStore()).then((x) => x.filter((e) => !e.archived).slice(0, 3)).catch(() => []);
  if (!L.length) return 0;
  box.replaceChildren(...L.map((e, i) => {
    const pick = carryOnOf(e);
    const go = el('button', { class: 'cpGo cpBtn primary', text: pick ? 'Continue' : 'Host', attrs: { type: 'button', title: pick ? pick.tip : 'Open the table to pick a map' }, on: { click: () => host(e) } });
    return el('div', { class: 'campCard' + (i ? '' : ' first'), data: { camp: e.id } }, [picOf(e),
      el('div', { class: 'cTxt' }, [...(i ? [] : [el('small', { text: 'Carry on' })]), el('b', { text: e.nm }), el('p', { text: cardLine(e) })]), go]);
  }));
  return L.length;
}
