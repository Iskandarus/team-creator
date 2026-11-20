// The reference team a checklist compares with: the values of each category, read from a project's team at one commit, and the text of each line.

import { readFileSync } from 'node:fs';

export const CATEGORIES = ['roles', 'tools', 'restrictions', 'cycle', 'board', 'checks', 'form', 'language'];

/** A reference that cannot be scored, said in one line. */
export class ReferenceError extends Error {}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** The reference of `raw`, refused naming the first category or line text it lacks. */
export function validReference(raw, ids) {
  if (!isObject(raw)) throw new ReferenceError('the reference is not a JSON object');
  for (const category of CATEGORIES) if (!isObject(raw[category])) throw new ReferenceError(`the reference has no ${category} category`);
  for (const id of ids) if (typeof raw.lines?.[id] !== 'string') throw new ReferenceError(`the reference has no text for ${id}`);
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
