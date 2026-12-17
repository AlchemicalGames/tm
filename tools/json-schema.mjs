// A small JSON Schema checker for schemas/*.json: the part of the standard those files use, so the library's own check
// (which runs without installing anything) needs no package. A keyword it doesn't know is an error, never ignored.
import { readFileSync } from 'node:fs';

const INFO = new Set(['$schema', '$id', '$defs', 'title', 'description']);
const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const isType = (v, type) => (type === 'integer' ? Number.isInteger(v) : typeOf(v) === type);

const RULES = {
  type: (v, want) => ([].concat(want).some((type) => isType(v, type)) ? [] : [`should be ${[].concat(want).join(' or ')}, is ${typeOf(v)}`]),
  enum: (v, list) => (list.includes(v) ? [] : [`${JSON.stringify(v)} is not one of ${list.join(', ')}`]),
  const: (v, want) => (v === want ? [] : [`should be ${JSON.stringify(want)}`]),
  pattern: (v, source) => (typeof v !== 'string' || new RegExp(source, 'u').test(v) ? [] : [`${JSON.stringify(v)} doesn't match ${source}`]),
  minimum: (v, least) => (typeof v !== 'number' || v >= least ? [] : [`${v} is less than ${least}`]),
  minLength: (v, least) => (typeof v !== 'string' || v.length >= least ? [] : ['is empty']),
  minItems: (v, least) => (!Array.isArray(v) || v.length >= least ? [] : [`needs at least ${least} entries`]),
  maxItems: (v, most) => (!Array.isArray(v) || v.length <= most ? [] : [`has more than ${most} entries`]),
  required: (v, keys) => (typeOf(v) !== 'object' ? [] : keys.filter((key) => !Object.hasOwn(v, key)).map((key) => `has no ${key}`)),
};
const at = (path, key) => (path ? `${path}.${key}` : String(key));

/** Every way `value` breaks `schema`, as [{ path, problem }] (the path inside the value, '' for the value itself). */
export function checkSchema(value, schema, root = schema, path = '') {
  const found = [];
  for (const [word, rule] of Object.entries(schema)) {
    if (INFO.has(word)) continue;
    if (word === '$ref') {
      const part = /^#\/\$defs\/(\w+)$/.exec(rule);
      if (!part || !root.$defs[part[1]]) throw new Error(`schema: can't follow ${rule}`);
      found.push(...checkSchema(value, root.$defs[part[1]], root, path));
    } else if (word === 'properties' || word === 'additionalProperties') {
      if (word === 'properties' && typeOf(value) === 'object') for (const [key, inner] of Object.entries(rule)) if (Object.hasOwn(value, key)) found.push(...checkSchema(value[key], inner, root, at(path, key)));
      if (word === 'additionalProperties' && typeOf(value) === 'object') for (const key of Object.keys(value)) {
        if (Object.hasOwn(schema.properties || {}, key)) continue;
        if (rule === false) found.push({ path, problem: `has an unknown field "${key}"` });
        else if (rule !== true) found.push(...checkSchema(value[key], rule, root, at(path, key)));
      }
    } else if (word === 'items') {
      if (Array.isArray(value)) value.forEach((entry, i) => found.push(...checkSchema(entry, rule, root, at(path, i))));
    } else if (RULES[word]) found.push(...RULES[word](value, rule).map((problem) => ({ path, problem })));
    else throw new Error(`schema: unknown keyword ${word}`);
  }
  return found;
}

/** One of this repo's schemas (schemas/<name>.schema.json). */
export const readSchema = (name) => JSON.parse(readFileSync(new URL(`../schemas/${name}.schema.json`, import.meta.url), 'utf8'));

/** checkSchema's answer as lines of text, an entry of `list` named by its id ("spell.web: range.ft should be integer, is string"). */
export function schemaProblems(doc, schema, list = '') {
  return checkSchema(doc, schema).map(({ path, problem }) => {
    const [key, i, ...rest] = path.split('.');
    const entry = key === list && i !== undefined && doc[list][i];
    return entry ? `${entry.id || `${list} ${i}`}:${rest.length ? ' ' + rest.join('.') : ''} ${problem}` : `${path ? path + ' ' : ''}${problem}`;
  });
}
