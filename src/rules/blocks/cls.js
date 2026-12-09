// TM1.13.0: where the always-loaded bar code finds the class features (tm1.13.0-plan.md). The class slot files
// (slots/classes/*.slots.json) and their reader (rules/class-read.js) load only when a character of that class needs
// them (srd/load.js needClasses); the reader then puts itself here. Until it has, a character shows no class
// features. Tiny on purpose: it is in every first download.

/** { read: the reader (bar, pools, attacks…) once a class file has loaded, have: the class keys loaded }. */
export const CLS = { read: null, have: new Set() };
