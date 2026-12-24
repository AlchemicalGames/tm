// One small inline icon set (Lucide-style strokes) for toolbars, buttons and menus.
// iconSvg(name, size) gives the SVG text; fillIcons(root) fills every element marked data-icon="name".
//
// Moved from the frozen v63 app (TMEIcon), unchanged apart from being a module.
const P = {
  select: 'M4 3l7 17 2-7 7-2z',
  stairs: 'M3 21h4v-4h4v-4h4V9h4V5h2 M3 21V17',
  stamp: 'M5 22h14 M19 18H5v-3a2 2 0 0 1 2-2h3l-1-5a3 3 0 1 1 6 0l-1 5h3a2 2 0 0 1 2 2z',
  wall: 'M3 5h18v14H3z M3 10h18 M3 15h18 M9 5v5 M15 10v5 M9 15v4',
  paint: 'M18.4 2.6a2 2 0 0 1 3 3L12 15l-3-3z M9 12c-2 0-4 1.5-4 4 0 1.5-1 2.5-2 3 2 1 6 1 7.5-.5S11 14 9 12z',
  fog: 'M17.5 19H8a5 5 0 1 1 1.2-9.9A6 6 0 0 1 21 11.5 3.8 3.8 0 0 1 17.5 19z',
  pick: 'M2 22l1-1h3l9-9 M3 21v-3l9-9 M15 6l3-3a2.1 2.1 0 0 1 3 3l-3 3 1 1-2 2-6-6 2-2z',
  undo: 'M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  fit: 'M8 3H5a2 2 0 0 0-2 2v3 M21 8V5a2 2 0 0 0-2-2h-3 M3 16v3a2 2 0 0 0 2 2h3 M16 21h3a2 2 0 0 0 2-2v-3',
  grid: 'M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18',
  tiles: 'M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 13h8v8h-8z',
  roof: 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6',
  play: 'M6 4l14 8-14 8z',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
  open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  export: 'M3 3h18v18H3z M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5L5 21',
  gear: 'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  new: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 18v-6 M9 15h6',
  pin: 'M12 17v5 M9 10.8V4h6v6.8l3 3.2v1H6v-1z',
  x: 'M18 6L6 18 M6 6l12 12',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  front: 'M12 19V5 M5 12l7-7 7 7',
  back: 'M12 5v14 M19 12l-7 7-7-7',
  copy: 'M9 9h12v12H9z M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  trash: 'M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6',
  flip: 'M12 3v18 M16 7l4 5-4 5z M8 7l-4 5 4 5z',
  rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8 M21 3v5h-5',
  edit: 'M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  trap: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z M12 9v4 M12 17h.01',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5',
  bucket:
    'M19 11l-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2a2 2 0 0 0 2.8 0z M5 2l5 5 M2 13h15 M22 20a2 2 0 1 1-4 0c0-1.6 2-4 2-4s2 2.4 2 4z',
  eraser: 'M7 21l-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 21z M22 21H7 M5 11l9 9',
  raise: 'M8 3l4 8 5-5 5 15H2z',
  lower: 'M2 21h20 M12 3v12 M7 10l5 5 5-5',
  scatter:
    'M7 20h10 M10 20c5.5-2.5.8-6.4 3-10 M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z',
  room: 'M4 4h16v16H4z',
  line: 'M4 20L20 4',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  flag: 'M4 22V4 M4 4h13l-2 4 2 4H4',
  spark: 'M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z M19 16v4 M17 18h4 M5 3v3 M3.5 4.5h3',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3',
  sound: 'M11 5L6 9H2v6h4l5 4z M15.5 8.5a5 5 0 0 1 0 7',
  token: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6.8 18.2a6 6 0 0 1 10.4 0',
  ruler: 'M3 17L17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2',
  book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z M4 20a2 2 0 0 0 2 2h13v-4 M8 7h7 M8 10h5',
  aoe: 'M4 20L12 4l8 16 M4 20q8 3 16 0',
  ping: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 12h.01',
  tv: 'M3 5h18v12H3z M8 21h8 M12 17v4',
  screen:
    'M8 3H5a2 2 0 0 0-2 2v3 M21 8V5a2 2 0 0 0-2-2h-3 M3 16v3a2 2 0 0 0 2 2h3 M16 21h3a2 2 0 0 0 2-2v-3 M9 9h6v6H9z',
  chev: 'M9 6l6 6-6 6',
  // TM1.0.5: a leaf (the old round crown on a stem read as the female sign); World, nature and wildlife
  tree: 'M5 19C5 10.5 10.5 4 20 4c0 9.5-6.5 15-15 15z M5 19l8.5-8.5 M10 14h4.5 M10 14V9.5',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5z M3 8l9 5 9-5 M12 13v8',
  cart: 'M2 7h14l-1 8H3z M16 10h4l2 5h-6 M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  window: 'M3 4h18v14H3z M8 22h8 M12 18v4',
  // TM1.0.4
  swords: 'M14.5 17.5L3 6V3h3l11.5 11.5 M13 19l6-6 M16 16l4 4 M19 21l2-2 M14.5 6.5L18 3h3v3l-3.5 3.5 M5 14l4 4 M7 17l-3 3 M3 19l2 2',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  down: 'M6 9l6 6 6-6',
  // TM1.20.0: the Home button on every DM-side page, and the Armoury card
  home: 'M3 11l9-8 9 8 M5 9.5V21h5v-6h4v6h5V9.5',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M12 3v18',
  // TM1.21.0: the home page's rows, the sidebars and the icon audit
  key: 'M21 2l-2 2 M11.4 11.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z M11.4 11.6L15.5 7.5 M15.5 7.5l3 3L22 7l-3-3 M15.5 7.5L19 4',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  userPlus: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 8v6 M22 11h-6',
  compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z',
  hammer: 'M13 8l-9 9 3 3 9-9 M11 6l4-3 6 6-3 4z',
  login: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4 M10 17l5-5-5-5 M15 12H3',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2',
  flask: 'M9 3h6 M10 3v6l-5.5 9.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3 M7 15h10',
  scroll: 'M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 0 0-4 0v3h4 M19 17V5a2 2 0 0 0-2-2H4',
  arrow: 'M4 20L20 4 M20 4h-6 M20 4v6 M4 20l1-4 M4 20l4-1',
  dragon: 'M3 20c2-5 5-7 9-7l-3-4 5 1 2-5 2 4 3-1-2 4c2 1 3 3 3 5-3-1-5-1-7 0l-2 3-1-2c-3 0-6 1-9 2z M15 10h.01', // TM1.25.0: the Bestiary
  skull: 'M9 22v-3 M15 22v-3 M12 2a8 8 0 0 0-5 14.2V19h10v-2.8A8 8 0 0 0 12 2z M9 12h.01 M15 12h.01',
  dice: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M8 8h.01 M16 8h.01 M12 12h.01 M8 16h.01 M16 16h.01',
  check: 'M20 6L9 17l-5-5',
  checklist: 'M9 3h6v4H9z M15 5h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3 M9 14l2.2 2.2L15.5 12',
  ban: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M4.9 4.9l14.2 14.2',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M17 8l-5-5-5 5 M12 3v12',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4 M7 10l5 5 5-5 M12 15V3',
  feather: 'M20.2 12.2a6 6 0 0 0-8.5-8.5L5 10.5V19h8.5z M16 8L2 22 M17.5 15H9',
  heart: 'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z',
  bolt: 'M13 2L3 14h9l-1 8 10-12h-9z',
  wand: 'M15 4V2 M15 16v-2 M8 9h2 M20 9h2 M17.8 11.8L19 13 M17.8 6.2L19 5 M3 21l9-9 M12.2 6.2L11 5',
  gem: 'M6 3h12l4 6-10 13L2 9z M11 3L8 9l4 13 4-13-3-6 M2 9h20',
  bag: 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z M3 6h18 M16 10a4 4 0 0 1-8 0',
  crown: 'M2 18h20 M3 7l4 6 5-8 5 8 4-6-2 11H5z',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  unlink: 'M18.8 13.4l1.4-1.4a5 5 0 0 0-7.1-7.1l-1.4 1.4 M5.2 10.6L3.8 12a5 5 0 0 0 7.1 7.1l1.4-1.4 M8 2v3 M2 8h3 M16 22v-3 M22 16h-3',
  right: 'M5 12h14 M13 6l6 6-6 6',
  half: 'M12 2v20 M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z',
  skip: 'M5 4l10 8-10 8z M19 5v14',
  stop: 'M6 6h12v12H6z',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  gauge: 'M12 14l4-4 M3.3 19a10 10 0 1 1 17.4 0',
  feet: 'M4 16v-2.4C4 11.5 3 10.5 3 8c0-2.7 1.5-6 4.5-6C9.4 2 10 3.8 10 5.5c0 3.1-2 5.7-2 8.7V16a2 2 0 1 1-4 0z M20 20v-2.4c0-2.1 1-3.1 1-5.6 0-2.7-1.5-6-4.5-6C14.6 6 14 7.8 14 9.5c0 3.1 2 5.7 2 8.7V20a2 2 0 1 0 4 0z',
  image: 'M3 3h18v18H3z M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5L5 21',
  hand: 'M18 11V6a2 2 0 0 0-4 0v5 M14 10V4a2 2 0 0 0-4 0v6 M10 10.5V6a2 2 0 0 0-4 0v8 M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15',
};
export function iconSvg(n, s) {
  s = s || 18;
  return (
    '<svg class="ic" viewBox="0 0 24 24" width="' +
    s +
    '" height="' +
    s +
    '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    (P[n] || '') +
    '"/></svg>'
  );
}
export function fillIcons(root) {
  (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
    if (el.querySelector(':scope>svg.ic')) return;
    el.insertAdjacentHTML('afterbegin', iconSvg(el.dataset.icon, +el.dataset.size || 18));
  });
}
