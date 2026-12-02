// Reading a character file (TM0.9): a D&D Beyond PDF (its form boxes, read in this browser) or a character saved from
// this app as JSON. Fetched only when a file is chosen.
import { readPdfFields } from '../../library/pdf-fields.js';
import { cleanCharacter, fromDdbFields } from '../../rules/character.js';

/** Resolves to a cleaned character, or rejects with an Error whose message can be shown as it is. */
export async function readCharacterFile(file) {
  if (file.size > 25 * 1024 * 1024) throw new Error('That file is too big for a character sheet.');
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const isPdf = String.fromCharCode(...head) === '%PDF-';
  if (isPdf) {
    const fields = await readPdfFields(await file.arrayBuffer());
    return fromDdbFields(fields);
  }
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('That file isn’t a PDF or a character file. Export your character from D&D Beyond as a PDF.');
  }
  const c = cleanCharacter(data && data.character ? data.character : data);
  if (!c) throw new Error('That file doesn’t hold a character.');
  return { ...c, src: 'file' };
}

/** A D&D Beyond PDF's bytes (fetched from its Export PDF link) as a cleaned character. */
export async function readCharacterBytes(bytes) {
  return fromDdbFields(await readPdfFields(bytes));
}

/** A character as a file the player or DM can keep. */
export function characterFileText(c) {
  return JSON.stringify({ app: 'tabletop-map-editor', kind: 'character', character: c }, null, 1) + '\n';
}
