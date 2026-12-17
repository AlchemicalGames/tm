// Checks a library folder (a GitHub maps repo, or a "Folder on this computer"): every JSON file parses, the map index
// matches the maps, campaigns point to maps that are there, the slots, Armoury entries and book monsters have the shape in
// schemas/, and every slot and Armoury entry passes the app's own checks.
//
//   node tools/validate-content.mjs <folder>
//
// Reads only; prints each problem and fails if there are any.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkAll } from '../src/rules/blocks/index.js';
import { checkEntry } from '../src/rules/armoury.js';
import { indexLine, isCampaignId } from '../src/rules/campaign.js';
import RECIPES from '../src/engine/anim/recipes.js';
import { readSchema, schemaProblems } from './json-schema.mjs';

const SKIP = new Set(['.git', '.github', 'node_modules', 'project-docs']);

function jsonFiles(folder, at = '') {
  return readdirSync(join(folder, at), { withFileTypes: true }).flatMap((entry) => {
    const path = at ? `${at}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : jsonFiles(folder, path);
    return entry.name.endsWith('.json') ? [path] : [];
  });
}

const SCHEMAS = { slots: readSchema('slots'), armoury: readSchema('armoury'), monsters: readSchema('monsters') };
const doubles = (ids) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

/** Every problem in the library at `folder`, as lines of text. */
export function validateContent(folder) {
  const problems = [];
  const docs = new Map();
  for (const path of jsonFiles(folder)) {
    try {
      docs.set(path, JSON.parse(readFileSync(join(folder, path), 'utf8')));
    } catch (error) {
      problems.push(`${path}: not valid JSON (${error.message})`);
    }
  }

  // maps and their index
  const index = docs.get('maps/index.json');
  const maps = [...docs].filter(([path]) => /^maps\/[^/]+\.json$/.test(path) && path !== 'maps/index.json');
  if (index !== undefined && !Array.isArray(index)) problems.push('maps/index.json: not a list');
  else if (!index && maps.length) problems.push('maps/index.json is missing');
  else if (index) {
    for (const id of doubles(index.map((entry) => entry.id))) problems.push(`maps/index.json: ${id} is listed twice`);
    for (const entry of index) {
      const file = `maps/${entry.id}.json`;
      const map = docs.get(file);
      if (!map) {
        if (!existsSync(join(folder, file))) problems.push(`maps/index.json: ${entry.id} has no map file`);
        continue;
      }
      const real = { cols: map.cols, rows: map.rows, count: Array.isArray(map.objects) ? map.objects.length : 0 };
      for (const [key, value] of Object.entries(real)) if (entry[key] !== value) problems.push(`maps/index.json: ${entry.id} says ${key} ${entry[key]}, the map has ${value}`);
    }
    for (const [path] of maps) if (!index.some((entry) => `maps/${entry.id}.json` === path)) problems.push(`${path}: not in maps/index.json`);
  }
  for (const [path, map] of maps) if (!(map && map.cols > 0 && map.rows > 0 && Array.isArray(map.objects))) problems.push(`${path}: not a map (cols, rows and objects)`);

  // campaigns
  const campaigns = docs.get('campaigns/index.json');
  const own = [...docs].filter(([path]) => /^campaigns\/[^/]+\/campaign\.json$/.test(path));
  for (const [path, campaign] of own) {
    const id = path.split('/')[1];
    if (campaign.id !== id || !isCampaignId(campaign.id)) problems.push(`${path}: its id is "${campaign.id}"`);
    if (campaign.map && campaign.map.id && !existsSync(join(folder, 'maps', `${campaign.map.id}.json`))) problems.push(`${path}: its map ${campaign.map.id} isn't in maps/`);
    const line = Array.isArray(campaigns) && campaigns.find((entry) => entry.id === id);
    if (!line) problems.push(`${path}: not in campaigns/index.json`);
    else {
      const real = indexLine(campaign);
      for (const key of ['nm', 'map', 'mid']) if ((line[key] || '') !== real[key]) problems.push(`campaigns/index.json: ${id} says ${key} "${line[key]}", the campaign has "${real[key]}"`);
    }
  }
  for (const entry of Array.isArray(campaigns) ? campaigns : []) if (!existsSync(join(folder, 'campaigns', String(entry.id), 'campaign.json'))) problems.push(`campaigns/index.json: ${entry.id} has no campaign.json`);

  // slots and Armoury entries
  for (const [path, doc] of docs) {
    if (/^(slots|custom)\/.*slots\.json$/.test(path)) {
      if (!doc || !Array.isArray(doc.slots)) {
        problems.push(`${path}: no list of slots`);
        continue;
      }
      for (const problem of schemaProblems(doc, SCHEMAS.slots, 'slots')) problems.push(`${path}: ${problem}`);
      for (const slot of doc.slots) for (const problem of checkAll(slot, RECIPES)) problems.push(`${path}: ${problem}`);
      for (const id of doubles(doc.slots.map((slot) => slot && slot.id))) problems.push(`${path}: ${id} is there twice`);
    }
    if (/^armoury\/.*armoury\.json$/.test(path)) {
      if (!doc || !Array.isArray(doc.entries)) problems.push(`${path}: no list of entries`);
      else {
        for (const problem of schemaProblems(doc, SCHEMAS.armoury, 'entries')) problems.push(`${path}: ${problem}`);
        for (const entry of doc.entries) for (const problem of checkEntry(entry)) problems.push(`${path}: ${entry && entry.id}: ${problem}`);
      }
    }
    if (path === 'monsters/books.monsters.json') for (const problem of schemaProblems(doc, SCHEMAS.monsters)) problems.push(`${path}: ${problem}`);
  }
  return { problems, checked: docs.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) {
    console.error('Give the library folder: node tools/validate-content.mjs <folder>');
    process.exit(2);
  }
  const { problems, checked } = validateContent(resolve(process.argv[2]));
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `${problems.length} problem${problems.length > 1 ? 's' : ''} in ${checked} files.` : `${checked} files, all good.`);
  if (problems.length) process.exitCode = 1;
}
