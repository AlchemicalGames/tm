// Reading the filled-in form fields of a PDF (TM0.9: a D&D Beyond character sheet exported as PDF). Everything happens
// in the browser, on the file the player picked: nothing is uploaded and nothing asks D&D Beyond for anything.
//
// A small PDF reader, enough for form fields: it finds every field dictionary (a /T name, usually with a /V value),
// in plain objects and in compressed object streams, follows /Parent for full names and inherited values, and decodes
// PDF text strings (PDFDocEncoding or UTF-16). Fields come back in the order they appear in the file, which on a
// D&D Beyond sheet is the order they sit on the page (its spell list relies on that).

export class PdfError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const WS = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIM = new Set('()<>[]{}/%'.split('').map((c) => c.charCodeAt(0)));

/** A tiny PDF value parser over a latin1 string (one char per byte). */
function parser(s) {
  let i = 0;
  const skip = () => {
    for (;;) {
      while (i < s.length && WS.has(s.charCodeAt(i))) i++;
      if (s[i] === '%') while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++;
      else return;
    }
  };
  const word = () => {
    const start = i;
    while (i < s.length && !WS.has(s.charCodeAt(i)) && !DELIM.has(s.charCodeAt(i))) i++;
    return s.slice(start, i);
  };
  function literal() {
    i++; // (
    let depth = 1;
    let out = '';
    while (i < s.length) {
      const c = s[i++];
      if (c === '\\') {
        const e = s[i++];
        if (e === 'n') out += '\n';
        else if (e === 'r') out += '\r';
        else if (e === 't') out += '\t';
        else if (e === 'b') out += '\b';
        else if (e === 'f') out += '\f';
        else if (e === '\r') {
          if (s[i] === '\n') i++;
        } else if (e === '\n') {
          // a line break escaped away
        } else if (e >= '0' && e <= '7') {
          let oct = e;
          while (oct.length < 3 && s[i] >= '0' && s[i] <= '7') oct += s[i++];
          out += String.fromCharCode(parseInt(oct, 8) & 255);
        } else out += e;
      } else if (c === '(') {
        depth++;
        out += c;
      } else if (c === ')') {
        if (--depth === 0) break;
        out += c;
      } else out += c;
    }
    return { str: out };
  }
  function hex() {
    i++; // <
    const start = i;
    while (i < s.length && s[i] !== '>') i++;
    const digits = s.slice(start, i).replace(/[^0-9a-fA-F]/g, '');
    i++;
    let out = '';
    for (let k = 0; k < digits.length; k += 2) out += String.fromCharCode(parseInt((digits[k] + (digits[k + 1] || '0')), 16));
    return { str: out };
  }
  function value() {
    skip();
    const c = s[i];
    if (c === '<' && s[i + 1] === '<') {
      i += 2;
      const d = {};
      for (;;) {
        skip();
        if (s[i] === '>' && s[i + 1] === '>') {
          i += 2;
          return d;
        }
        if (i >= s.length) throw new Error('end of data in a dictionary');
        if (s[i] !== '/') {
          i++; // junk: step over it
          continue;
        }
        i++;
        const key = word();
        d[key] = value();
      }
    }
    if (c === '[') {
      i++;
      const a = [];
      for (;;) {
        skip();
        if (s[i] === ']') {
          i++;
          return a;
        }
        if (i >= s.length) throw new Error('end of data in an array');
        a.push(value());
      }
    }
    if (c === '(') return literal();
    if (c === '<') return hex();
    if (c === '/') {
      i++;
      return { name: word() };
    }
    const w = word();
    if (!w) {
      i++;
      return null;
    }
    if (/^[+-]?\d+$/.test(w)) {
      // maybe a reference: "12 0 R"
      const save = i;
      skip();
      const g = word();
      skip();
      if (/^\d+$/.test(g) && s[i] === 'R') {
        i++;
        return { ref: +w };
      }
      i = save;
      return +w;
    }
    if (/^[+-]?(\d*\.\d+|\d+\.?)$/.test(w)) return +w;
    if (w === 'true') return true;
    if (w === 'false') return false;
    return null;
  }
  return {
    at(pos) {
      i = pos;
      return value();
    },
    get pos() {
      return i;
    },
  };
}

// PDFDocEncoding differs from latin1 in 0x18-0x1f and 0x80-0x9f; the characters a character sheet uses are mapped
const DOC = { 0x80: '•', 0x81: '†', 0x82: '‡', 0x83: '…', 0x84: '—', 0x85: '–', 0x86: 'ƒ', 0x87: '⁄',
  0x88: '‹', 0x89: '›', 0x8a: '−', 0x8b: '‰', 0x8c: '„', 0x8d: '“', 0x8e: '”', 0x8f: '‘', 0x90: '’',
  0x91: '‚', 0x92: '™', 0x93: 'ﬁ', 0x94: 'ﬂ', 0x95: 'Ł', 0x96: 'Œ', 0x97: 'Š', 0x98: 'Ÿ', 0x99: 'Ž',
  0x9a: 'ı', 0x9b: 'ł', 0x9c: 'œ', 0x9d: 'š', 0x9e: 'ž', 0xa0: '€' };

/** A PDF text string as text: UTF-16 (with its byte-order mark), UTF-8 (with its mark) or PDFDocEncoding. */
export function pdfText(raw) {
  if (raw.charCodeAt(0) === 0xfe && raw.charCodeAt(1) === 0xff) {
    let out = '';
    for (let k = 2; k + 1 < raw.length; k += 2) out += String.fromCharCode((raw.charCodeAt(k) << 8) | raw.charCodeAt(k + 1));
    return out;
  }
  if (raw.charCodeAt(0) === 0xef && raw.charCodeAt(1) === 0xbb && raw.charCodeAt(2) === 0xbf)
    return new TextDecoder().decode(Uint8Array.from(raw.slice(3), (c) => c.charCodeAt(0)));
  let out = '';
  for (let k = 0; k < raw.length; k++) {
    const c = raw.charCodeAt(k);
    out += DOC[c] || raw[k];
  }
  return out;
}

const asText = (v) => (v && typeof v === 'object' && 'str' in v ? pdfText(v.str) : v && typeof v === 'object' && 'name' in v ? v.name : v === null || v === undefined ? '' : String(v));

async function inflate(latin1) {
  const bytes = Uint8Array.from(latin1, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  const out = new Uint8Array(await new Response(stream).arrayBuffer());
  let s = '';
  for (let k = 0; k < out.length; k += 0x8000) s += String.fromCharCode(...out.subarray(k, k + 0x8000));
  return s;
}

/**
 * The form fields of a PDF file (bytes: Uint8Array or ArrayBuffer). Resolves to { fields: [[name, value]…] in file
 * order, get(name) } where names are trimmed with runs of spaces made one. Rejects with PdfError 'notpdf', 'encrypted' or 'nofields'.
 */
export async function readPdfFields(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let k = 0; k < u8.length; k += 0x8000) s += String.fromCharCode(...u8.subarray(k, k + 0x8000));
  if (!s.startsWith('%PDF')) throw new PdfError('notpdf', 'That file isn’t a PDF.');
  const objects = new Map(); // object number -> parsed dictionary (no stream data)
  const order = []; // object numbers, in file order
  const P = parser(s);
  const head = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  const streams = [];
  while ((m = head.exec(s))) {
    let v;
    try {
      v = P.at(m.index + m[0].length);
    } catch {
      continue;
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const num = +m[1];
    objects.set(num, v);
    order.push(num);
    // stream objects: remember where the data is, and jump past it
    const after = s.slice(P.pos, P.pos + 20);
    const sm = /^\s*stream\r?\n/.exec(after);
    if (sm) {
      const start = P.pos + sm[0].length;
      const len = typeof v.Length === 'number' ? v.Length : -1;
      const exact = len >= 0 && /^\s*endstream/.test(s.slice(start + len, start + len + 14));
      let end = exact ? start + len : s.indexOf('endstream', start);
      if (end < 0) end = s.length;
      if (v.Type && v.Type.name === 'ObjStm') streams.push({ v, data: s.slice(start, end) });
      head.lastIndex = Math.max(head.lastIndex, end);
    }
  }
  if (/\/Encrypt\s/.test(s.slice(-4096)) || [...objects.values()].some((d) => d.Filter && d.Filter.name === 'Standard' && d.O)) {
    throw new PdfError('encrypted', 'That PDF is locked with a password, so its boxes can’t be read.');
  }
  // compressed object streams (newer PDFs keep their objects in these)
  for (const { v, data } of streams) {
    try {
      const flate = v.Filter && (v.Filter.name === 'FlateDecode' || (Array.isArray(v.Filter) && v.Filter.length === 1 && v.Filter[0].name === 'FlateDecode'));
      if (!flate) continue;
      const text = await inflate(data);
      const nums = text.slice(0, v.First | 0).trim().split(/\s+/).map(Number);
      const first = v.First | 0;
      const pairs = [];
      for (let k = 0; k + 1 < nums.length && pairs.length < (v.N | 0); k += 2) pairs.push([nums[k], nums[k + 1]]);
      for (const [num, off] of pairs) {
        try {
          const d = parser(text).at(first + off);
          if (d && typeof d === 'object' && !Array.isArray(d) && !objects.has(num)) {
            objects.set(num, d);
            order.push(num);
          }
        } catch {
          // one broken object: skip it
        }
      }
    } catch {
      // a stream that won't inflate: skip it
    }
  }
  const deref = (v) => (v && typeof v === 'object' && 'ref' in v ? objects.get(v.ref) : v);
  const fieldName = (d) => {
    const names = [];
    for (let q = d, k = 0; q && k < 20; q = deref(q.Parent), k++) if (q.T) names.unshift(asText(q.T));
    return names.join('.').trim().replace(/\s+/g, ' ');
  };
  const fieldValue = (d) => {
    for (let q = d, k = 0; q && k < 20; q = deref(q.Parent), k++) if (q.V !== undefined) return asText(deref(q.V));
    return '';
  };
  const fields = [];
  const seen = new Set();
  for (const num of order) {
    const d = objects.get(num);
    if (!d.T || (d.Kids && !d.Subtype)) continue; // a parent: its kids carry the place on the page
    const name = fieldName(d);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    fields.push([name, fieldValue(d)]);
  }
  if (!fields.length) throw new PdfError('nofields', 'That PDF has no filled-in boxes to read. Export the character sheet from D&D Beyond as a PDF.');
  const byName = new Map(fields);
  return { fields, get: (name) => byName.get(name) ?? '' };
}
