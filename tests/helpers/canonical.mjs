// "Same data" comparison for map files.
//
// Two things in a v63 map file have no meaningful order: the raised-ground cells ("elev") and the
// revealed fog cells ("fog.rev"). v63 writes them in the order they were painted; TM1 keeps them in
// typed arrays and writes them row by row. Everything else, including the order of objects, must
// match exactly. TM1's own additions ("tm", "ids") are removed before comparing.

function cellInside(key, cols, rows) {
  const match = /^(\d+),(\d+)$/.exec(key);
  return !!match && +match[1] < cols && +match[2] < rows;
}

function cellOrder(cols) {
  return (a, b) => {
    const [ax, ay] = a.split(',').map(Number);
    const [bx, by] = b.split(',').map(Number);
    return (ay * cols + ax) - (by * cols + bx);
  };
}

function canonicalLevel(level, cols, rows) {
  const out = { ...level };
  delete out.ids;
  if (out.elev && typeof out.elev === 'object') {
    const keys = Object.keys(out.elev).filter((key) => cellInside(key, cols, rows)).sort(cellOrder(cols));
    out.elev = Object.fromEntries(keys.map((key) => [key, out.elev[key]]));
  }
  if (out.fog && Array.isArray(out.fog.rev)) {
    const cells = [...new Set(out.fog.rev)].filter((key) => cellInside(key, cols, rows)).sort(cellOrder(cols));
    if (out.fog.on || cells.length) out.fog = { on: out.fog.on, rev: cells };
    else delete out.fog;
  }
  return out;
}

/** Parse map text and return it in canonical form (a plain object). */
export function canonicalMap(text) {
  const data = JSON.parse(text);
  const top = canonicalLevel(data, data.cols, data.rows);
  delete top.tm;
  if (top.levels) {
    top.levels = Object.fromEntries(Object.entries(top.levels)
      .map(([level, body]) => [level, canonicalLevel(body, data.cols, data.rows)]));
  }
  return top;
}

/** Canonical form as text; key order is kept, so a changed key order counts as a difference. */
export function canonicalMapText(text) {
  return JSON.stringify(canonicalMap(text));
}
