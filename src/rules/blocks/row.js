// TM1.0.8: the row of book rules data the bar has always read, made from a book slot (blocks/books.js), carrying the
// slot itself as `row.slot`. Kept apart and tiny: the DM table and each player's screen use it. Pure functions.

/** A slot's roll as the rows write it: "save:WIS", "atk:m", "atk" or "-". */
export const rollSay = (R) => (!R ? '-' : R.save ? 'save:' + R.save.toUpperCase() : R.attack ? (R.attack === 'any' ? 'atk' : 'atk:' + R.attack) : '-');

/** The row the bar reads for a book slot (or an edited SRD spell), with the slot itself as `slot`. */
export function rowOf(s) {
  if (!s || !s.name) return null;
  let row;
  if (s.kind === 'spell') {
    const B = s.book || {};
    row = { n: s.name, book: s.src, lvl: s.level || 0, time: s.cast || '', range: (s.range && s.range.say) || '', target: s.target || '', area: B.area || '', roll: B.roll || '-', effect: B.effect || '', conc: !!s.conc, dur: s.dur || '', scale: B.scale || '', does: s.does || '' };
  } else {
    row = { n: s.name, book: s.src, type: s.group || '', from: s.from || '', time: s.cast || '', target: s.target || '', roll: s.rollSay !== undefined ? s.rollSay : rollSay(s.roll), cost: s.cost || '-', does: s.does || '' };
  }
  if (s.check) row.check = 1;
  row.slot = s;
  return row;
}
