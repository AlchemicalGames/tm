// Stamp art: the wind-driven stamps (windsock, weathervane, flags, banners, washing lines, tents).
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { STAMPS } from './core-set.js';
import { ANIM_STILL } from './animated.js';
import {
  W53BAN,
  W53FLAG,
  W53SOCK,
  W53TENT,
  W53VANE,
  W53WASH,
  w53Banner,
  w53Flag,
  w53Sock,
  w53Tent,
  w53Vane,
  w53Wash,
} from './wind-objects.js';
export let W53;

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  W53 = {
    windsock: {
      name: 'Windsock (animated)',
      cat: 'Travel & camp',
      aobj: 1,
      w: 2.3,
      h: 2.3,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53SOCK.length,
      vn: W53SOCK.map((a) => a[0]),
      af: (g, v, t) => w53Sock(g, v || 0, t),
      draw(g) {
        w53Sock(g, artVars.VAR, ANIM_STILL);
      },
    },
    weathervane: {
      name: 'Weathervane (animated)',
      cat: 'Buildings & town',
      top: 1,
      roofy: 1,
      aobj: 1,
      w: 1.2,
      h: 1.2,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53VANE.length,
      vn: W53VANE.map((a) => a.n),
      af: (g, v, t) => w53Vane(g, v || 0, t),
      draw(g) {
        w53Vane(g, artVars.VAR, ANIM_STILL);
      },
    },
    flag: {
      name: 'Flag (animated)',
      cat: 'Buildings & town',
      aobj: 1,
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53FLAG.length,
      vn: W53FLAG.map((a) => a[0]),
      af: (g, v, t) => w53Flag(g, v || 0, t),
      draw(g) {
        w53Flag(g, artVars.VAR, ANIM_STILL);
      },
    },
    banner: {
      name: 'Banner (animated)',
      cat: 'Battle & siege',
      aobj: 1,
      w: 3.2,
      h: 3.2,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53BAN.length,
      vn: W53BAN.map((a) => a[0]),
      af: (g, v, t) => w53Banner(g, v || 0, t),
      draw(g) {
        w53Banner(g, artVars.VAR, ANIM_STILL);
      },
    },
    washline: {
      name: 'Washing line (animated)',
      cat: 'Yard & farm',
      aobj: 1,
      w: 3.3,
      h: 2,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53WASH.length,
      vn: W53WASH.map((a) => a.n),
      af: (g, v, t) => w53Wash(g, v || 0, t),
      draw(g) {
        w53Wash(g, artVars.VAR, ANIM_STILL);
      },
    },
    flaptent: {
      name: 'Tent or awning, flapping (animated)',
      cat: 'Travel & camp',
      aobj: 1,
      w: 2.2,
      h: 2.7,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      wind: 1,
      nv: W53TENT.length,
      vn: W53TENT.map((a) => a.n),
      af: (g, v, t) => w53Tent(g, v || 0, t),
      draw(g) {
        w53Tent(g, artVars.VAR, ANIM_STILL);
      },
    },
  };
  for (const k in W53) STAMPS[k] = W53[k];
}
