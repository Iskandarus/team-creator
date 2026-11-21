// The reference team a checklist compares with: the values of each category, read from a project's team at one commit, the text of each line, the stack words no team file may hold and the notes that are not scored.

import { readFileSync } from 'node:fs';

export const CATEGORIES = ['roles', 'tools', 'restrictions', 'cycle', 'board', 'checks', 'form', 'language'];

export const NOTES = ['rules', 'firstTasks', 'kept'];

/** The strings files a reference without `language.strings` wants: the Russian ARB file. */
export const DEFAULT_STRINGS = ['ARB'];

/** A reference that cannot be scored, said in one line. */
export class ReferenceError extends Error {}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

const isTexts = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string' && item.trim() !== '');

function optionalTexts(holder, key, field) {
  if (holder?.[key] !== undefined && !isTexts(holder[key])) throw new ReferenceError(`the reference's ${field} is not a list of texts`);
}

/** The reference of `raw`, refused naming the first category, line text or optional field it lacks or holds wrong. */
export function validReference(raw, ids) {
  if (!isObject(raw)) throw new ReferenceError('the reference is not a JSON object');
  for (const category of CATEGORIES) if (!isObject(raw[category])) throw new ReferenceError(`the reference has no ${category} category`);
  for (const id of ids) if (typeof raw.lines?.[id] !== 'string') throw new ReferenceError(`the reference has no text for ${id}`);
  for (const [key, inner] of [['stack', ['forbidden']], ['notes', NOTES]]) {
    if (raw[key] === undefined) continue;
    if (!isObject(raw[key])) throw new ReferenceError(`the reference's ${key} is not an object`);
    for (const name of inner) optionalTexts(raw[key], name, `${key}.${name}`);
  }
  optionalTexts(raw.language, 'strings', 'language.strings');
  return raw;
}

export function readReference(file, ids) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ReferenceError(`the reference ${file} cannot be read: ${error.message.split('\n')[0]}`);
  }
  return validReference(raw, ids);
}

/** The files of the project the team must leave as they are. */
export const keptOf = (reference) => reference.notes?.kept ?? [];

export const stackWordsOf = (reference) => reference.stack?.forbidden ?? [];

export const stringsOf = (reference) => reference.language.strings ?? DEFAULT_STRINGS;
