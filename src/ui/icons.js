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
