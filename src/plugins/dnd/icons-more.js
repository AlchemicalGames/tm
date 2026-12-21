// @ts-check
// more slot icons, in the same hand-drawn 24 × 24 style as icons.js (currentColor: the slot colours them by
// kind). They load at the first click or key (action-bar.js), so neither first download grows; until then a slot
// shows the plain icon its kind or spell has always had.
import { ICONS } from './icons.js';

const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
const F = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
export const ICONS2 = {
  // weapons
  dagger: S('<path d="M21 3l-7.5 9.5-2-2z"/><path d="M8.5 10l5.5 5.5M11.8 13.2 6.5 18.5"/><circle cx="5.5" cy="19.5" r="1.3"/>'),
  axe: S('<path d="M5 21 15 11M12 8c1-3 4-5 8-5-1 4-1 7-4 9-2 1-3 0-4-4z"/>'),
  hammer: S('<path d="M5 21l9-9M11 6l4-3 6 6-3 4zM13 8l3 3"/>'),
  spear: S('<path d="M4 20 17 7M17 7l-1-4 5 1-4 3zM15 9l3 3"/>'),
  staff: S('<path d="M6 21 16 8"/><circle cx="17.5" cy="6.5" r="2.5"/><path d="M20 3l1-1M21 7h1"/>'),
  sling: S('<path d="M4 4c3 6 5 9 8 10s6-1 8-4"/><circle cx="12" cy="14" r="2"/>'),
  whip: S('<path d="M4 20l3-3M7 17c4-4 2-9 6-11s7 1 6 5-5 4-7 2"/>'),
  crossbow: S('<path d="M4 20L18 6M9 3c6 0 12 6 12 12M9 3l5 7 7 5M8 16l-2.5 1M6 18l-1.5-1.5"/>'),
  // natural attacks
  claw: S('<path d="M6 4c1 5 0 9-2 13M11 3c1 6 1 11-1 17M16 4c1 5 1 9-1 13M20 6c0 4 0 7-2 10"/>'),
  tail: S('<path d="M3 18c4 0 6-2 7-5s3-6 7-6 4 3 2 5-4 1-4-1M17 7l3-3"/>'),
  horn: S('<path d="M5 20c2-8 6-13 14-16-2 4-4 7-6 9s-5 5-8 7zM8 15l3 2"/>'),
  sting: S('<path d="M4 6c4 0 7 2 9 5s4 7 7 8M17 18l3 1-1-3M8 8l-1 3M11 10l-2 2"/>'),
  tentacle: S('<path d="M6 21c0-5 2-8 5-10s4-5 2-7-5 0-4 3M10 21c1-3 3-5 6-6s4-3 3-5"/>', '<circle cx="11" cy="16" r=".9" fill="currentColor"/>'),
  breath: S('<path d="M3 12h4M7 12c3-4 6-6 10-6M7 12c3 4 6 6 10 6M10 12h11M17 6l3-1M17 18l3 1"/>'),
  web: S('<path d="M12 3v18M3 12h18M5.5 5.5l13 13M18.5 5.5l-13 13M8 12a4 4 0 0 1 4-4 4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4"/>'),
  slam: S('<path d="M8 3v7M12 3v7M16 3v7M6 10h12l-1 4H7zM4 20l3-3M20 20l-3-3M12 21v-4"/>'),
  // damage types
  fire: S('<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-3 5-3 8a6 6 0 0 0 6 6z"/><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-2 2.5-3.5 2.5-5 1 1.5 2.5 3 2.5 5A2.5 2.5 0 0 1 12 21"/>'),
  frost: S('<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  lightning: S('<path d="M13 2 6 13h5l-2 9 8-12h-5l2-8z"/>'),
  acid: S('<path d="M12 3c3 4 5 7 5 10a5 5 0 0 1-10 0c0-3 2-6 5-10zM5 20h2M17 20h2"/>', '<circle cx="10" cy="14" r="1" fill="currentColor"/>'),
  poison: S('<path d="M9 3h6M10 3v5l-4 7a4 4 0 0 0 3.5 6h5a4 4 0 0 0 3.5-6l-4-7V3"/>', '<circle cx="10.5" cy="16" r="1" fill="currentColor"/><circle cx="13.5" cy="14" r=".8" fill="currentColor"/>'),
  necrotic: S('<path d="M12 3c-4 0-7 3-7 7 0 3 2 4 2 6v2h10v-2c0-2 2-3 2-6 0-4-3-7-7-7zM9 21h6M10 18v3M14 18v3"/>', '<circle cx="9.5" cy="11" r="1.4" fill="currentColor"/><circle cx="14.5" cy="11" r="1.4" fill="currentColor"/>'),
  radiant: S('<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>'),
  thunder: S('<path d="M3 12h2M7 8v8M10 5v14M13 8v8M16 10v4M19 11v2"/>'),
  psychic: S('<path d="M12 4c-4 0-7 3-7 6.5 0 2 1 3.5 2 4.5v4h5M12 4c4 0 7 3 7 6.5 0 2-1 3.5-2 4.5v4h-5"/><path d="M9 11c1-2 5-2 6 0M9 14c1 1 5 1 6 0"/>'),
  force: S('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 8l4 2.2v4.6L12 17l-4-2.2v-4.6z"/>'),
  // defence and wards
  shield: S('<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>'),
  ward: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>'),
  armour: S('<path d="M8 3h8l3 3-2 3v11H7V9L5 6zM8 3c1 2 3 3 4 3s3-1 4-3M12 6v14"/>'),
  'armour-medium': S('<path d="M7 4h10l2 3-2 2v11H7V9L5 7z"/><path d="M9 11c1 1 2 1 3 0 1 1 2 1 3 0M9 14c1 1 2 1 3 0 1 1 2 1 3 0M9 17c1 1 2 1 3 0 1 1 2 1 3 0"/>'),
  'armour-heavy': S('<path d="M8 9V6a4 4 0 0 1 8 0v3zM8 7h8M12 4v5"/><path d="M5 12l3-2h8l3 2-1 3h-2v6H8v-6H6zM12 12v9"/>'),
  // minds and senses
  charm: S('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/><path d="M15 3l2 2M19 4l-1 2"/>'),
  sleep: S('<path d="M19 14a8 8 0 1 1-9-11 6 6 0 0 0 9 11z"/><path d="M15 3h4l-4 4h4"/>'),
  fear: S('<path d="M12 3a8 8 0 0 0-8 8v9l3-2 2 2 3-2 3 2 2-2 3 2v-9a8 8 0 0 0-8-8z"/><path d="M9 10v2M15 10v2M10 16c1-1 3-1 4 0"/>'),
  ear: S('<path d="M7 9a5 5 0 0 1 10 0c0 3-2 4-3 6s-1 5-4 5a3 3 0 0 1-3-3M10 9a2 2 0 0 1 4 0c0 1-1 2-2 2"/>'),
  speak: S('<path d="M4 5h16v10H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>'),
  music: S('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  command: S('<path d="M4 9v6h3l6 4V5L7 9zM16 9c1 1 1 5 0 6M19 7c2 2 2 8 0 10"/>'),
  // moving and changing
  teleport: S('<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="7" r="2.5"/><path d="M8 15c2-4 3-5 8-6" stroke-dasharray="2 2.5"/>'),
  wings: S('<path d="M12 9c-2-4-6-5-10-4 1 4 4 7 8 7M12 9c2-4 6-5 10-4-1 4-4 7-8 7M12 9v11M9 13c-2 2-4 3-6 3M15 13c2 2 4 3 6 3"/>'),
  jump: S('<path d="M4 20h16M6 20c2-10 10-14 12-14M15 3l3 3-4 1"/>'),
  climb: S('<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>'),
  swim: S('<path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0M14 11l-3-4h-4"/><circle cx="17" cy="6" r="2"/>'),
  beast: S('<path d="M4 9l3-5 3 4h4l3-4 3 5v5c0 4-4 7-8 7s-8-3-8-7z"/><path d="M9 13h.01M15 13h.01M11 17h2"/>'),
  grow: S('<path d="M4 20 20 4M20 4h-6M20 4v6M4 20h6M4 20v-6"/>'),
  shrink: S('<path d="M14 10 20 4M14 10h5M14 10V5M10 14l-6 6M10 14H5M10 14v5"/>'),
  mask: S('<path d="M3 6c3-1 6-1 9 1 3-2 6-2 9-1 0 7-3 12-9 12S3 13 3 6z"/><path d="M7 10c1-1 2-1 3 0M14 10c1-1 2-1 3 0M10 15c1 .7 3 .7 4 0"/>'),
  mirror: S('<rect x="6" y="3" width="12" height="15" rx="6"/><path d="M12 18v3M9 21h6M9 8l3-2M9 12l6-4"/>'),
  // the world
  summon: S('<circle cx="12" cy="16" r="5"/><path d="M12 11V3M9 6l3-3 3 3M8 16h8"/>', '<circle cx="12" cy="16" r="1.3" fill="currentColor"/>'),
  skull: S('<path d="M12 3a7 7 0 0 0-7 7c0 3 1.5 4.5 2.5 5.5V19h9v-3.5c1-1 2.5-2.5 2.5-5.5a7 7 0 0 0-7-7zM10 19v2M14 19v2"/>', '<circle cx="9.5" cy="11" r="1.5" fill="currentColor"/><circle cx="14.5" cy="11" r="1.5" fill="currentColor"/>'),
  hand: S('<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V14c0 4-3 7-6.5 7-2.5 0-4-1.5-5-3.5L4 14a1.5 1.5 0 0 1 2.6-1.5L8 15"/>'),
  chain: S('<rect x="3" y="9" width="9" height="6" rx="3"/><rect x="12" y="9" width="9" height="6" rx="3"/>'),
  potion: S('<path d="M10 3h4M10 3v5l-4 5a5 5 0 1 0 12 0l-4-5V3M7 14h10"/>'),
  light: S('<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', '<circle cx="12" cy="12" r="2" fill="currentColor"/>'),
  dark: F('M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'),
  wall: S('<path d="M3 6h18v13H3zM3 10.5h18M3 15h18M8 6v4.5M14 6v4.5M11 10.5V15M17 10.5V15M8 15v4M14 15v4"/>'),
  cloud: S('<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17 18z"/>'),
  plant: S('<path d="M12 21V10M12 13c-4 0-7-3-7-7 4 0 7 3 7 7zM12 10c0-4 3-7 7-7 0 4-3 7-7 7z"/>'),
  earth: S('<path d="M3 20l5-9 3 4 4-8 6 13z"/><path d="M8 11l1.5 2.5"/>'),
  water: S('<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 14c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>'),
  wind: S('<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/>'),
  ice: S('<path d="M12 2l3 6-3 14-3-14zM5 9l4 3-2 8M19 9l-4 3 2 8"/>'),
  // time, buffs and the rest
  time: S('<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/>'),
  buff: S('<path d="M12 21V7M7 12l5-5 5 5M7 17l5-5 5 5"/>'),
  debuff: S('<path d="M12 3v14M7 12l5 5 5-5M7 7l5 5 5-5"/>'),
  bless: S('<path d="M12 3v18M7 8h10"/><path d="M5 4l1.5 1.5M19 4l-1.5 1.5"/>'),
  key: S('<circle cx="8" cy="8" r="4.5"/><path d="M11.5 11.5 20 20M16 16l2-2M18.5 18.5l1.5-1.5"/>'),
  trap: S('<path d="M3 17h18M5 17l2-6 2 6 2-6 2 6 2-6 2 6 2-6 1 6"/>'),
  dice: S('<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/>'),
  coin: S('<ellipse cx="12" cy="12" rx="8" ry="9"/><path d="M12 7v10M9.5 9.5c0-1 1-2 2.5-2s2.5 1 2.5 2-1 1.5-2.5 1.5-2.5.7-2.5 2 1 2 2.5 2 2.5-1 2.5-2"/>'),
  tool: S('<path d="M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2z"/>'),
  horse: S('<path d="M7 21v-6l-3-2 3-5c1-3 4-5 8-5l1 3 4 2-1 3-3-1-2 4v7"/>'),
  door: S('<path d="M6 21V4h12v17M3 21h18"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/>'),
  // class features, spells and items
  smite: S('<path d="M16 4l-9 9M16 4h4v4l-9 9M6 12l6 6M4.5 19.5l2-2"/><path d="M20 13v2M19 18l1.5 1.5M15 20h2"/>'),
  sneak: S('<path d="M5 20c0-8 3-15 7-15s7 7 7 15"/><path d="M8.5 13c1-1 2-1.5 3.5-1.5s2.5.5 3.5 1.5M9.5 15.5h.01M14.5 15.5h.01"/>'),
  ki: S('<circle cx="12" cy="12" r="8"/><path d="M12 4a4 4 0 0 1 0 8 4 4 0 0 0 0 8"/><circle cx="12" cy="8" r=".8"/><circle cx="12" cy="16" r=".8"/>'),
  pact: S('<path d="M6 4c0 4 2 6 6 6s6-2 6-6M12 10v10M8 16h8M9 20h6"/>'),
  metamagic: S('<path d="M4 12c3-6 5 6 8 0s5 6 8 0M12 3v3M12 18v3"/>'),
  wildshape: S('<circle cx="7" cy="6" r="2"/><path d="M7 8v6M4 11h6M7 14l-2 6M7 14l2 6"/><path d="M14 10l1.5-3 1.5 2h2l1.5-2 1 3v4l-2 3h-3l-2-3z"/>'),
  inspire: S('<path d="M12 2l1.4 2.8 3 .5-2.2 2 .6 3-2.8-1.5-2.8 1.5.6-3-2.2-2 3-.5z"/><path d="M10 20v-6l6-1.5v6"/><circle cx="8.5" cy="20" r="1.5"/><circle cx="14.5" cy="18.5" r="1.5"/>'),
  secondwind: S('<path d="M3 9h10a3 3 0 1 0-3-3M3 13h13a3 3 0 1 1-3 3"/><path d="M19 3.5c-1-1-3 0-2 2l2 2 2-2c1-2-1-3-2-2z"/>'),
  rest: S('<path d="M12 3c2 3 4 4 4 7a4 4 0 0 1-8 0c0-2 2-3 2-5 1 1 2 2 2 3"/><path d="M5 20l14-4M5 16l14 4"/>'),
  missile: S('<path d="M3 5l11 4M3 12h12M3 19l11-4"/><path d="M14 9l-3-3M14 9l-4 1M15 12l-3-2.5M15 12l-3 2.5M14 15l-4-1M14 15l-3 3"/><path d="M18 12h3"/>'),
  counter: S('<circle cx="12" cy="12" r="8"/><path d="M10 8v8l4-4-4-4M14 8v8"/><path d="M5.5 18.5l13-13"/>'),
  haste: S('<path d="M7 3v9l-3 4v4h12l2-2-5-3V3z"/><path d="M14 6h6M14 9h5M15 12h3"/>'),
  silence: S('<path d="M4 5h16v10h-9l-5 4v-4H4z"/><path d="M3 21L21 3"/>'),
  detect: S('<path d="M2 14s4-6 10-6 10 6 10 6-4 6-10 6S2 14 2 14z"/><circle cx="12" cy="14" r="2.5"/><path d="M12 2v3M18 3l-1.5 2.5M6 3l1.5 2.5"/>'),
  ritual: S('<path d="M3 21h18M4 21v-3h8v3M12 21v-3h8v3"/><path d="M14 15V8h3v7M15.5 8V6.5M15.5 2.5c1 1 1 2 0 3-1-1-1-2 0-3z"/>'),
  deathsave: S('<path d="M12 21l-7-7a4.5 4.5 0 0 1 7-5.5 4.5 4.5 0 0 1 7 5.5z"/><path d="M10 13h.01M14 13h.01M11 16.5h2"/>'),
  bandage: S('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M12 10v7M8.5 13.5h7"/>'),
  wand: S('<path d="M4 20L15 9"/><path d="M18 2v3M18 9v3M14 7h3M19 7h3M15.5 4.5l1 1M20.5 9.5l-1-1"/>'),
  // weapons with their own shape
  battleaxe: S('<path d="M12 3v18M12 6c-3-2-6-2-8 0 1 3 1 6 0 9 2 2 5 2 8 0M12 6c3-2 6-2 8 0-1 3-1 6 0 9-2 2-5 2-8 0"/>'),
  mace: S('<path d="M4 20l8.5-8.5"/><circle cx="15.5" cy="8.5" r="3.5"/><path d="M15.5 2.5V5M21.5 8.5H19M19.8 4.2l-1.6 1.6M19.8 12.8l-1.6-1.6M11.2 4.2l1.6 1.6"/>'),
  polearm: S('<path d="M4 21 15 10M15 10c0-4 2-6 6-8-1 4-2 7-6 8zM13 8l3 3"/>'),
  trident: S('<path d="M4 20 14 10M11 7l6 6M11 7l3-3M14 10l5-5M17 13l3-3"/>'),
  // gear (the Items tab and the Armoury)
  ammo: S('<path d="M5 19 19 5M5 19 11.5 3M5 19 21 12.5"/><path d="M15.5 5H19v3.5M9.3 4.5 11.5 3l1 2.4M18.6 10.6l2.4 1.9-2.5 1.1"/><path d="M3 21l2-2M2.5 18l2.5 1 1 2.5"/>'),
  stones: S('<path d="M3 17c0-2.5 2-4 4.5-4S12 14.5 12 17s-2 3-4.5 3S3 19.5 3 17zM12.5 18c0-2 2-3.5 4.5-3.5s4 1.5 4 3.5-1.8 2.5-4 2.5-4.5-.5-4.5-2.5zM8.5 9c0-2 1.5-3.5 3.5-3.5S15.5 7 15.5 9 14 11.5 12 11.5 8.5 11 8.5 9z"/>'),
  torch: S('<path d="M10.5 13h3l-.8 8h-1.4zM9.5 10h5v3h-5zM9.5 11.5h5"/><path d="M12 9c-3-1-3.5-3.5-1.5-6 .3 1.6 1.4 2.2 2 3.2.4-.8.6-1.6.4-2.6 2 1.6 2.4 4.4-.9 5.4z"/>'),
  lantern: S('<path d="M10 3h4M12 3v2M8 7h8M8.5 7l-.5 11h8l-.5-11M7 18h10M12 11c-1 1-1 2.5 0 3.5 1-1 1-2.5 0-3.5z"/>'),
  candle: S('<path d="M9 10h6v10H9zM7 20h10M12 10V8M12 7.5c-1.2-1-1.2-3 0-4.5 1.2 1.5 1.2 3.5 0 4.5z"/>'),
  rope: S('<ellipse cx="12" cy="11" rx="8" ry="5"/><ellipse cx="12" cy="11" rx="4.5" ry="2.5"/><path d="M20 11c0 4-2 7-5 9"/>'),
  crowbar: S('<path d="M6 21 16.5 5.5c1.3-2 4.5-1.5 4.5 1M6 21l-2.5-1.5"/>'),
  rations: S('<path d="M3 15c0-4 3.5-7 8.5-7S20 11 20 15v2H3z"/><path d="M7 10.5l1.5 3M11 9.5l1.5 3.5M15 10l1.5 3.5M2 20h19"/>'),
  flask: S('<path d="M10 3h4v4h-4zM10 7c-3.5 1-6 3.5-6 7a8 7 0 0 0 16 0c0-3.5-2.5-6-6-7M5 14h14"/>'),
  caltrops: S('<path d="M12 3v8M12 11l-7 5M12 11l7 5M12 11l-1.5 9M12 3l-1.5 1.5M12 3l1.5 1.5"/>'),
  bell: S('<path d="M6 17c1-2 1-4.5 1-7a5 5 0 0 1 10 0c0 2.5 0 5 1 7zM4 17h16M10 20a2 2 0 0 0 4 0M12 3v2"/>'),
  quill: S('<path d="M20 3C12 4.5 7 9.5 5 19M20 3c-1.5 6-5.5 10-11 11.5M10 10l3 1M4 21l1.5-2.5"/>'),
  scroll: S('<path d="M7 4h11a2 2 0 0 1 0 4h-2v10a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h2zM7 16h8M10 8h3M10 11h3M18 8H8"/>'),
  chest: S('<path d="M3 11h18v9H3zM3 11c0-4 4-6.5 9-6.5s9 2.5 9 6.5M3 14h18M10.5 12.5h3v3h-3z"/>'),
  clothes: S('<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3c-1 2-2.5 2.5-4 2.5S9 5 8 3z"/>'),
  holy: S('<path d="M8.5 3 12 9l3.5-6"/><circle cx="12" cy="15" r="5.5"/><path d="M12 12v6M9 15h6"/>'),
  bag: S('<path d="M9.5 6.5h5L16 3H8zM9.5 6.5C5.5 9 3.5 13 4.5 17c.8 3 3 4 7.5 4s6.7-1 7.5-4c1-4-1-8-5-10.5M9 10h6"/>'),
};

// a slot file's kind → the bar's kind (its colour in rules/actions.js KINDS: attack red, spell blue, ability orange,
// interaction green, combat move yellow, trait cream, feat purple, item teal)
export const FILE_KIND = { attack: 'atk', spell: 'spell', ability: 'abil', feat: 'feat', trait: 'trait', item: 'item', move: 'mech', interaction: 'int', monster: 'abil', legendary: 'abil', lair: 'abil' };
/** A slot's colour: its own `colour`, else its kind's. */
export const kindColour = (s) => (s && s.colour) || COLOUR[FILE_KIND[s && s.kind]] || COLOUR.abil;
// the same colours as rules/actions.js KINDS (tests/unit/tm190.test.mjs checks): the Lab doesn't load the bar's rules,
// and importing them here would split the first downloads' chunks (budgets.test.mjs)
export const COLOUR = { atk: '#ef5a50', spell: '#5aa9ff', abil: '#f39a3d', int: '#5cc970', mech: '#e6c84a', trait: '#d8d2c2', feat: '#b78cf2', item: '#3cc4b4' };
/** A slot's icon, coloured by kind, as HTML (the Lab's list, the + catalogue). */
export const iconHtml = (s) => `<i class="sic" style="color:${kindColour(s)}">${ICONS2[s && s.icon] || ICONS[s && s.icon] || ICONS[BAR_ICON[FILE_KIND[s && s.kind]]] || ICONS.abil}</i>`;
const BAR_ICON = { atk: 'sword', spell: 'spell', abil: 'abil', feat: 'star', trait: 'book', item: 'use', mech: 'dash', int: 'use' };
