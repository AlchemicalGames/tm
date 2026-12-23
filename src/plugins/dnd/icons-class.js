// @ts-check
// The class and subclass icons for the action bar's class section (bar-class.js), in the slot icons' 24 × 24 line
// style. Loads with the first character that has a class, never in a first download. Subclasses are keyed by short ids
// made from their names; the name the bar shows comes from the character's sheet, never from here.

/** class key → inner SVG */
export const CLASS_ICONS = {
  artificer: '<path d="M14 4a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9z"/><circle cx="6" cy="6" r="2"/><path d="M6 2.5v1M6 8.5v1M2.5 6h1M8.5 6h1"/>',
  barbarian: '<path d="M12 3v18"/><path d="M12 6c-3-2-6-1-7 1 0 3 2 5 4 5 1 0 2-1 3-2M12 6c3-2 6-1 7 1 0 3-2 5-4 5-1 0-2-1-3-2"/>',
  bard: '<ellipse cx="9" cy="15" rx="5" ry="5.5"/><path d="M12.5 11L19 4M17 3l3 3M7.5 13.5l3 3"/><circle cx="9" cy="15" r="1"/>',
  cleric: '<path d="M7 3l5 6 5-6"/><circle cx="12" cy="14" r="5"/><path d="M12 11v6M9 14h6"/>',
  druid: '<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l8-8M9 15h4M11 13V9"/>',
  fighter: '<path d="M12 5l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V7z"/><path d="M3 21L21 3M18 3h3v3"/>',
  monk: '<circle cx="12" cy="12" r="9"/><path d="M9 17v-6a1 1 0 0 1 2 0V8a1 1 0 0 1 2 0v3a1 1 0 0 1 2 0v3c0 2-1 3-3 3z"/>',
  paladin: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 7v10M8.5 11h7"/>',
  ranger: '<path d="M6 3c8 1 14 7 15 15M6 3l15 15"/><path d="M3 21 21.5 2.5M17.5 2.5h4v4M6 18H2.5M6 18v3.5"/>',
  rogue: '<path d="M3 18c0-7 2-12 6-12s6 5 6 12"/><path d="M6.5 13c1-1 1.5-1 2.5-1s1.5 0 2.5 1"/><path d="M21 8l-3.5 7.5M15.5 14l3.5 1.5M16.5 16.5l-1 3.5"/>',
  sorcerer: '<path d="M12 3c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 3 3 3 1-2 0-5 0-7z"/><path d="M12 14l1.2 2-1.2 2-1.2-2z"/>',
  warlock: '<path d="M5 3c0 4 2 6 4 7M19 3c0 4-2 6-4 7"/><path d="M3 15s3-5 9-5 9 5 9 5-3 5-9 5-9-5-9-5z"/><circle cx="12" cy="15" r="2"/>',
  wizard: '<path d="M3 20h18M6 20c1-5 3-13 8-17-1 4 0 8 4 17"/><path d="M11 12l.7 1.4 1.5.2-1.1 1 .3 1.5-1.4-.7-1.4.7.3-1.5-1.1-1 1.5-.2z"/>',
};

/** class key → { subclass id → inner SVG } */
export const SUB_ICONS = {
  artificer: {
    alchemist: '<path d="M9 3h6M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M10 16h.01M14 18h.01M12.5 13.5h.01"/>',
    armorer: '<path d="M6 11a6 6 0 0 1 12 0v6l-2 3H8l-2-3z"/><path d="M8 12h8v2.5H8zM12 5v4"/>',
    artillerist: '<path d="M3 13l14-6 2 4-14 6z"/><circle cx="8" cy="18" r="3"/><path d="M19.5 9l2-1"/>',
    'battle-smith': '<path d="M4 9h10l2-3h3l1 3-2 2v7h-2v-4H8v4H6v-5l-2-2z"/><path d="M17.5 8h.01"/>',
  },
  barbarian: {
    berserker: '<path d="M4 9l5 2M20 9l-5 2M8 14h.01M16 14h.01M8 19c2-2 6-2 8 0M5 4l3 2.5M19 4l-3 2.5"/>',
    totem: '<rect x="8" y="3" width="8" height="6" rx="1"/><rect x="8" y="9" width="8" height="6" rx="1"/><path d="M8 15h8v6H8zM4 10h4M16 10h4M10.5 6h.01M13.5 6h.01M10 12h4"/>',
    ancestral: '<path d="M4 21v-9a5 5 0 0 1 10 0v9l-2-2-1.5 2-1.5-2-1.5 2-1.5-2z" stroke-dasharray="2.5 2"/><path d="M19 2v20M17 5l2-3 2 3"/>',
    'storm-herald': '<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1A4 4 0 0 1 17 15"/><path d="M12 12l-2 4h4l-2 5"/>',
    zealot: '<path d="M7 11a5 5 0 0 1 10 0v2H7zM9 13v8M15 13v8"/><path d="M12 2v3M5 5l2 2M19 5l-2 2"/>',
    beast: '<path d="M6 4c1 6 0 11-2 16M11 4c1 6 0 11-2 16M16 4c1 6 0 11-2 16M20 6c0 5-1 9-2 12"/>',
    'wild-magic': '<circle cx="12" cy="6" r="2.5"/><path d="M8 21v-6a4 4 0 0 1 8 0v6"/><path d="M4 7l2 2-2 2 2 2M20 7l-2 2 2 2-2 2"/>',
    battlerager: '<path d="M7 6h10v14H7z"/><path d="M7 9H3M7 13H3M7 17H3M17 9h4M17 13h4M17 17h4M10 6V2M14 6V2"/>',
  },
  bard: {
    lore: '<path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6v14"/>',
    valor: '<path d="M10 3l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V5z"/><path d="M17 21v-6l4-1v5"/><circle cx="15.7" cy="21" r="1.3"/>',
    glamour: '<path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z"/><path d="M7 19c2 2 8 2 10 0M19 14v3M17.5 15.5h3"/>',
    swords: '<path d="M4 4l11 11M4 4h3M4 4v3M20 4L9 15M20 4h-3M20 4v3M13 17l4 4M11 17l-4 4M15 13l3 3M9 13l-3 3"/>',
    whispers: '<path d="M3 9h7M3 13h5M3 17h3"/><path d="M13 6a5 5 0 0 1 7 5c0 2-2 3-2 5a2.5 2.5 0 0 1-5 0M15.5 10a1.5 1.5 0 0 1 2.5 1"/>',
    creation: '<path d="M8 20v-8l8-2v8"/><circle cx="6" cy="20" r="2"/><circle cx="14" cy="18" r="2"/><path d="M19 2v4M17 4h4M5 3l1 2M3 7h2"/>',
    eloquence: '<path d="M4 5h16v10h-9l-5 4v-4H4z"/><path d="M7.5 10c1-2 3-2 4.5 0s3 2 4.5 0"/>',
    spirits: '<path d="M7 21v-8h4v8M9 13v-2M9 6.5c1 1 1 2 0 3-1-1-1-2 0-3z"/><path d="M14 12c0-4 2-7 5-7 1 3 0 6-2 7-1 1-1 3-3 3z" stroke-dasharray="2 1.6"/>',
  },
  cleric: {
    knowledge: '<path d="M3 6c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1z"/><path d="M7 12.5s2-2 5-2 5 2 5 2-2 2-5 2-5-2-5-2z"/>',
    life: '<path d="M12 20l-7-7a4.5 4.5 0 0 1 7-5.5 4.5 4.5 0 0 1 7 5.5z"/><path d="M12 9.5v6M9 12.5h6"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    nature: '<path d="M12 21v-8M12 13c-5 0-7-3-6-7 3 0 5 1 6 4 1-3 3-4 6-4 1 4-1 7-6 7z"/><path d="M8 21h8"/>',
    tempest: '<path d="M13 2l-6 9h5l-2 6 7-10h-5z"/><path d="M3 21c2-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/>',
    trickery: '<path d="M3 8c3-2 6-2 9 0 3-2 6-2 9 0 0 5-2 8-5 8-2 0-3-2-4-2s-2 2-4 2c-3 0-5-3-5-8z"/><path d="M6 11h3M15 11h3"/>',
    war: '<path d="M5 21V3M5 4h13l-3 4 3 4H5"/><path d="M8.5 6l1.5 2-1.5 2"/>',
    forge: '<path d="M3 10h13c0 3-2 4-5 4v3h4v3H5v-3h4v-3c-3 0-6-1-6-4z"/><path d="M15 2l5 5M18 4l-3 3"/>',
    grave: '<path d="M7 20V9a5 5 0 0 1 10 0v11M4 20h16M12 9v6M9.5 11.5h5"/>',
    order: '<path d="M12 3v17M7 20h10M5 6h14M5 6l-3 6c1 2 5 2 6 0zM19 6l-3 6c1 2 5 2 6 0z"/>',
    peace: '<path d="M3 13c3 0 5-2 6-5 1 3 3 4 6 4l4-3 2 1-3 3c-1 4-5 7-10 7l2-3c-4 0-6-2-7-4z"/>',
    twilight: '<path d="M2 17h20M5 21h14M7 17a5 5 0 0 1 10 0"/><path d="M12 5v3M5 9l2 2M19 9l-2 2"/>',
    arcana: '<circle cx="12" cy="12" r="9"/><path d="M12 5l6 10H6z"/><circle cx="12" cy="11.5" r="1.8"/>',
  },
  druid: {
    land: '<path d="M2 20l7-12 4 6 3-4 6 10z"/><path d="M7 11.5l2 1 1.2-2"/>',
    moon: '<path d="M15 3a9 9 0 1 0 6 13A7 7 0 0 1 15 3z"/>',
    dreams: '<path d="M14 4a6 6 0 1 0 6 9 5 5 0 0 1-6-9z"/><path d="M5 4v2M4 5h2M8 18v2M7 19h2M17 18v3M15.5 19.5h3"/>',
    shepherd: '<path d="M7 21V8a4 4 0 0 1 8 0c0 2-2 2-2 0"/><path d="M14 16c2-2 5-2 6 0-1 2-4 3-6 0zM14 16l-2 2"/>',
    spores: '<path d="M4 12a8 7 0 0 1 16 0z"/><path d="M10 12v8h4v-8M8 8.5h.01M12 6.5h.01M16 8.5h.01"/>',
    stars: '<path d="M4 18l5-6 6 2 5-9"/><circle cx="4" cy="18" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="14" r="1.5"/><circle cx="20" cy="5" r="1.5"/>',
    wildfire: '<path d="M12 2c4 5 7 8 7 12a7 7 0 0 1-14 0c0-4 3-6 4-9 1 2 2 3 3 3 0-2 0-4 0-6z"/><path d="M10 15h.01M14 15h.01"/>',
  },
  fighter: {
    champion: '<path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 13v4M8 20h8M9 17h6"/>',
    'battle-master': '<path d="M4 21h13M6 21v-3h9v3M7 18c0-4 1-6 3-8l-3-1 2-5c4 0 7 3 7 9v5"/><path d="M11 7h.01"/>',
    'eldritch-knight': '<path d="M14 3l-9 9M14 3h3v3l-9 9M4 11l5 5M3 18l2-2"/><path d="M18 12v6M15 15h6M16 13l4 4M20 13l-4 4"/>',
    'arcane-archer': '<path d="M3 21L19 5M19 5h-5M19 5v5M3 21l1-4M3 21l4-1"/><circle cx="10" cy="14" r="3"/>',
    cavalier: '<path d="M21 3L10 14"/><path d="M8 10l-4 1v5c0 2 2 4 4 5 2-1 4-3 4-5v-2"/><path d="M18 3h3v3"/>',
    samurai: '<path d="M21 3C16 8 11 12 7 14"/><path d="M5 11l4 4M6 14l-3 3M2 18l2 2"/>',
    'psi-warrior': '<path d="M12 3c-3 0-6 2-6 5 0 2 1 3 2 4v3h8v-3c1-1 2-2 2-4 0-3-3-5-6-5zM12 3v12"/><path d="M12 15v7M9.5 18h5"/>',
    'rune-knight': '<path d="M6 21l2-17h8l2 17z"/><path d="M12 7v10M12 9l3 2M12 13l-3 2"/>',
    'purple-dragon': '<path d="M5 21V3M5 4h14l-3 4 3 4H5"/><path d="M8.5 10c1-3 3-4.5 6-4.5-2 1-3 2-3 4.5"/>',
  },
  monk: {
    'open-hand': '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 10V4a1.5 1.5 0 0 1 3 0v7M14 10V5a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.5-1.5L8 13"/>',
    shadow: '<path d="M12 3a9 9 0 1 0 0 18 7 7 0 0 1 0-18z"/><path d="M14.5 10h.01M18 10h.01"/>',
    'four-elements': '<path d="M7 3l4 7H3zM17 10l4-7h-8zM7 14l4 7H3zM4.7 18h4.6M17 21l4-7h-8zM14.7 17h4.6"/>',
    drunken: '<path d="M5 8h10v12H5zM15 10h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2"/><path d="M5 8c0-3 3-3 4-2 1-2 5-2 6 1M8 11v6M12 11v6"/>',
    kensei: '<path d="M20 4L8 16"/><path d="M8 16c-2 0-4 1-4 4 3 0 4-2 4-4z"/><path d="M15 6l3 3"/>',
    'sun-soul': '<circle cx="7" cy="17" r="3"/><path d="M10 14l10-10M12 16l8-8M8 12l8-8"/><path d="M3 13l1 1M3 21l1-1M11 21l-1-1"/>',
    mercy: '<path d="M4 10c0-4 3-6 7-6 3 0 5 2 5 4l6 8c-4 0-7-1-9-3-1 2-3 3-5 3-3 0-4-3-4-6z"/><circle cx="9" cy="9" r="1.5"/>',
    'astral-self': '<circle cx="12" cy="6" r="2.5"/><path d="M8 21v-6a4 4 0 0 1 8 0v6"/><path d="M6 13c-3-1-4-4-3-8M18 13c3-1 4-4 3-8" stroke-dasharray="2 2"/>',
    'long-death': '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/><path d="M10.5 17.5h.01M13.5 17.5h.01"/>',
  },
  paladin: {
    devotion: '<path d="M12 2v14M8 16h8M12 16v5M10 21h4"/><path d="M6 5l2 2M18 5l-2 2M5 10h2M17 10h2"/>',
    ancients: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 18v-6M12 12c-3 0-4-2-3-4 2 0 3 1 3 3 0-2 1-3 3-3 1 2 0 4-3 4z"/>',
    vengeance: '<path d="M2 10s4-5 10-5 10 5 10 5-4 5-10 5S2 10 2 10z"/><circle cx="12" cy="10" r="2"/><path d="M12 15v7M9 18h6"/>',
    conquest: '<path d="M5 20V10a7 7 0 0 1 14 0v10"/><path d="M5 13h14M9 13v7M15 13v7M5 10L2 5M19 10l3-5"/>',
    redemption: '<path d="M8 8a3 3 0 0 1 0 6H6a3 3 0 0 1 0-6zM18 10a3 3 0 0 1 0 6h-2a3 3 0 0 1 0-6z"/><path d="M11 9.5l2-2M11 14.5l2 2"/>',
    glory: '<path d="M12 21c-5-2-8-6-8-12M12 21c5-2 8-6 8-12"/><path d="M5 9c1 0 2 1 2 2M5 13c1 0 3 0 3 2M7 17c1-1 3-1 3 1M19 9c-1 0-2 1-2 2M19 13c-1 0-3 0-3 2M17 17c-1-1-3-1-3 1"/><path d="M12 3l1 2h2l-1.5 1.5.5 2-2-1-2 1 .5-2L9 5h2z"/>',
    watchers: '<path d="M8 21l1-12h6l1 12M7 9h10M8 9V5h8v4"/><path d="M10.5 14s.7-1 1.5-1 1.5 1 1.5 1-.7 1-1.5 1-1.5-1-1.5-1z"/>',
    crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/><path d="M5 21h14"/>',
  },
  ranger: {
    hunter: '<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="M11 13l9-9M17 4h3v3"/>',
    'beast-master': '<path d="M4 3l4 5h8l4-5v9l-3 5-5 4-5-4-3-5z"/><path d="M9 12h.01M15 12h.01M11 16h2"/>',
    'gloom-stalker': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 12s2.5-3 6-3 6 3 6 3-2.5 3-6 3-6-3-6-3z"/><circle cx="12" cy="12" r="1"/>',
    'horizon-walker': '<path d="M2 19h20"/><ellipse cx="12" cy="10" rx="5" ry="7"/><path d="M12 6v8M10 12l2 2 2-2"/>',
    'monster-slayer': '<path d="M5 3c1 4 3 6 7 6s6-2 7-6"/><path d="M9 8l1 3M15 8l-1 3"/><path d="M12 13v9M9 19l3 3 3-3"/>',
    'fey-wanderer': '<circle cx="12" cy="12" r="2"/><path d="M12 10c-2-3-1-6 0-7 1 1 2 4 0 7M14 12c3-2 6-1 7 0-1 1-4 2-7 0M12 14c2 3 1 6 0 7-1-1-2-4 0-7M10 12c-3 2-6 1-7 0 1-1 4-2 7 0"/>',
    swarmkeeper: '<circle cx="12" cy="12" r="3"/><path d="M5 5h.01M9.5 3h.01M19 6h.01M21 11h.01M4 12h.01M6 18h.01M11 21h.01M17 19h.01M15 4h.01M20 16h.01" stroke-width="2.6"/>',
  },
  rogue: {
    thief: '<path d="M9 4h6l-2 3h-2zM8 8c-3 3-4 6-4 9 0 2 2 4 8 4s8-2 8-4c0-3-1-6-4-9z"/><path d="M12 11v7M13.5 12.5H11a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3h-2.5"/>',
    assassin: '<path d="M21 3l-7.5 9.5-2-2z"/><path d="M8.5 10l5.5 5.5M11.8 13.2 6.5 18.5"/><path d="M5 4c0 2-2 3-2 4a2 2 0 0 0 4 0c0-1-2-2-2-4z"/>',
    'arcane-trickster': '<path d="M8 21v-4l-3-4 1-1 3 2V5a1.3 1.3 0 0 1 2.6 0v6M11.6 10V4a1.3 1.3 0 0 1 2.6 0v6M14.2 10V5.5a1.3 1.3 0 0 1 2.6 0V14c0 3-2 5-5 5" stroke-dasharray="3 1.8"/>',
    inquisitive: '<circle cx="10" cy="10" r="6.5"/><path d="M14.8 14.8L21 21"/><path d="M6.5 10s1.5-2 3.5-2 3.5 2 3.5 2-1.5 2-3.5 2-3.5-2-3.5-2z"/>',
    mastermind: '<path d="M4 3h16M7 3v6M12 3v4M17 3v6"/><circle cx="12" cy="9.5" r="2"/><path d="M12 11.5v5M7 9l3.5 4M17 9l-3.5 4M10 21l2-4.5 2 4.5"/>',
    scout: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    swashbuckler: '<path d="M21 3L10 14"/><path d="M6.5 12.5l5 5M8.5 15.5 4 20"/><path d="M7 15a4 4 0 0 0 4-4" />',
    phantom: '<path d="M6 21V11a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z"/><path d="M10 11h.01M14 11h.01"/>',
    soulknife: '<path d="M20 3l-7 9-2-2z" stroke-dasharray="2 1.5"/><path d="M8 10l5 5M10.5 12.5 5 18"/><path d="M3 7l2 1M6 3.5l1 2M16 18l2 1M19 15l1 2"/>',
  },
  sorcerer: {
    draconic: '<path d="M3 20c2-8 6-14 18-16-3 3-4 6-4 9-2-1-4-1-6 1 0-2-1-3-3-3 0 3-2 6-5 9z"/>',
    'wild-magic': '<path d="M12 3l8 5v8l-8 5-8-5V8z"/><path d="M12 3v8l8-3M12 11l-8-3M12 11v10"/>',
    'divine-soul': '<ellipse cx="12" cy="4" rx="4" ry="1.5"/><path d="M12 8v13M12 12c-3-3-7-3-9-1 2 0 3 2 5 2-2 1-2 3-1 4 2-1 4-3 5-5M12 12c3-3 7-3 9-1-2 0-3 2-5 2 2 1 2 3 1 4-2-1-4-3-5-5"/>',
    shadow: '<path d="M3 13l3-4h4l2-4 2 4 5 1 2 3-3 1v5H8l-2-3H3z"/><path d="M15 11h.01"/>',
    storm: '<path d="M3 4h18M5 8h14M7 12h10M9 16h6M11 20h2"/>',
    'aberrant-mind': '<circle cx="12" cy="9" r="5"/><circle cx="12" cy="9" r="1.5"/><path d="M8 13c-1 3-3 4-5 4M12 14v6c0 1-1 2-2 2M16 13c1 3 3 4 5 4"/>',
    clockwork: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
  },
  warlock: {
    archfey: '<path d="M12 9v12M12 11C9 5 3 6 4 11s6 4 8 2M12 11c3-6 9-5 8 0s-6 4-8 2"/><circle cx="12" cy="5.5" r="2"/>',
    fiend: '<path d="M12 21V8M7 3v4a5 5 0 0 0 10 0V3M12 3v5M9 21h6"/>',
    'great-old-one': '<path d="M2 11s4-6 10-6 10 6 10 6-4 6-10 6S2 11 2 11z"/><path d="M12 8c-1 2-1 4 0 6"/><path d="M6 17c-1 2-3 3-4 3M18 17c1 2 3 3 4 3M12 17v5"/>',
    celestial: '<path d="M12 7l1.5 3 3 .5-2.2 2 .5 3-2.8-1.5-2.8 1.5.5-3-2.2-2 3-.5z"/><path d="M8 11c-3-1-5-3-6-6 3 1 5 2 6 4M16 11c3-1 5-3 6-6-3 1-5 2-6 4"/>',
    hexblade: '<path d="M18 3L6 15M18 3h3v3L9 18M5 14l5 5M3 21l2-2"/><path d="M11 9s1.5-2 3.5-2" /><circle cx="13.5" cy="9.5" r="1"/>',
    fathomless: '<path d="M7 3c0 5 2 6 4 8s3 5 0 7-6-1-4-3 4 0 3 2M15 4c2 2 3 4 3 7"/><path d="M3 21c2-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0"/>',
    genie: '<path d="M3 14h13c2 0 3-2 5-4-2 0-3 1-5 1H8c0-2-1-3-3-3S2 10 3 14z"/><path d="M7 14c0 3 2 4 5 4s5-1 5-4M9 21h6M12 18v3M11 6.5c1 1 1 2 0 3-1-1-1-2 0-3z"/>',
    undying: '<path d="M19 12a7 7 0 1 1-3-5.7"/><path d="M15 3.5l2.5 3-3.5 1"/><path d="M12 9v6M9 12h6"/>',
    undead: '<path d="M5 12a7 7 0 0 1 14 0c0 3-2 4-2 6H7c0-2-2-3-2-6z"/><path d="M9 18v3h6v-3M9.5 12h.01M14.5 12h.01M7 4.5L5.5 2M17 4.5l1.5-2.5M12 4V1.5"/>',
  },
  wizard: {
    abjuration: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/><path d="M12 7v9M9 10l3-3 3 3"/>',
    conjuration: '<ellipse cx="12" cy="18" rx="8" ry="3"/><path d="M12 15V4M9 7l3-3 3 3"/>',
    divination: '<circle cx="12" cy="10" r="7"/><path d="M7 21h10l-2-4H9z"/><path d="M8 10s2-2 4-2 4 2 4 2-2 2-4 2-4-2-4-2z"/>',
    enchantment: '<path d="M12 12a1 1 0 1 1 1 1 2.5 2.5 0 1 1-2.5-2.5 4 4 0 1 1 4 4 5.5 5.5 0 1 1-5.5-5.5"/>',
    evocation: '<path d="M12 3l2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z"/>',
    illusion: '<circle cx="9" cy="7" r="2.5"/><path d="M5 21v-5a4 4 0 0 1 8 0v5"/><g stroke-dasharray="2 1.6"><circle cx="15" cy="7" r="2.5"/><path d="M14 12.5a4 4 0 0 1 5 3.5v5"/></g>',
    necromancy: '<path d="M3 21h18"/><path d="M9 21v-7M9 14V7M12 14V5M15 14V7M17.5 14v-4M9 14h8.5M6 17l3-3"/>',
    transmutation: '<path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4"/><path d="M10 10h4v4h-4z"/>',
    'war-magic': '<path d="M10 4l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V6z"/><path d="M19 13v6M16 16h6"/>',
    bladesinging: '<path d="M15 3l-9 9M15 3h3v3l-9 9M5 11l5 5M4 16l-2 2"/><path d="M17 21v-6l4-1v5"/><circle cx="15.7" cy="21" r="1.3"/>',
    scribes: '<path d="M20 3C11 4 6 10 5 19l2-2c2-1 6-2 8-5-2 0-3 0-4-1 3 0 6-2 7-4-2 0-3 0-3-1 2-1 4-2 5-3z"/><path d="M3 21l2-2"/>',
  },
};

const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const lead = (a, b) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i;
};
/**
 * The subclass id a sheet's subclass text names, within its class ("School of Evocation", "Evoker" → 'evocation'),
 * or ''. Every part of the id must share at least its first 3 letters with a word of the text; the closest wins.
 */
export function subKey(k, text) {
  const words = String(text || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 1);
  let best = '';
  let top = 0;
  for (const id of Object.keys(SUB_ICONS[k] || {})) {
    let score = 0;
    for (const p of id.split('-')) {
      const m = Math.max(0, ...words.map((w) => lead(p, w)));
      if (m < Math.min(3, p.length)) {
        score = 0;
        break;
      }
      score += m;
    }
    if (score > top) (top = score), (best = id);
  }
  return best;
}
/** A class's icon as SVG, or its subclass's when the text names one ('' for an unknown class). */
export function classIcon(k, sub = '') {
  const s = sub && subKey(k, sub);
  return s ? S(SUB_ICONS[k][s]) : CLASS_ICONS[k] ? S(CLASS_ICONS[k]) : '';
}
