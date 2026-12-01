// Short stable ids for map objects, tokens and the like.
import { secureRandom } from './random.js';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
export const ID_LENGTH = 4;
const ID_PATTERN = /^[0-9a-z]{4,12}$/;

export const isId = (value) => typeof value === 'string' && ID_PATTERN.test(value);

export function makeId(random = secureRandom, length = ID_LENGTH) {
  let id = '';
  for (let i = 0; i < length; i++) id += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return id;
}

/** Hands out ids that are unique within one set (one map, one game). */
export function createIdSource(random = secureRandom, taken = new Set()) {
  return {
    taken,
    /** Mark an id that already exists; returns false if it was taken before (a duplicate). */
    claim(id) {
      if (taken.has(id)) return false;
      taken.add(id);
      return true;
    },
    next() {
      let length = ID_LENGTH;
      for (let attempt = 0; ; attempt++) {
        if (attempt && attempt % 20 === 0) length++;
        const id = makeId(random, length);
        if (!taken.has(id)) {
          taken.add(id);
          return id;
        }
      }
    },
  };
}
