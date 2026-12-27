// What counts as an answer on a question: what it accepts, and when an answer is enough.

import { isDeepStrictEqual } from 'node:util';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** Whether `value` says anything: no value, null and an empty text do not. */
export const isGiven = (value) => value !== undefined && value !== null && (typeof value !== 'string' || isText(value));

const shown = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

function isNumberFor({ whole, above }, value) {
  return typeof value === 'number' && Number.isFinite(value) && (whole !== true || Number.isInteger(value)) && (above === undefined || value > above);
}

const numberWords = ({ whole, above }) => `${whole === true ? 'a whole number' : 'a number'}${above === undefined ? '' : ` above ${above}`}`;

/** What is wrong with `value` for a question that accepts `rule`, never naming the value, or undefined when it fits. */
export function problemOf(rule, value) {
  if (rule === undefined || !isGiven(value)) return undefined;
  if (rule.list === true) return Array.isArray(value) && value.every(isText) ? undefined : 'must be a list of texts';
  if (rule.oneOf?.some((allowed) => isDeepStrictEqual(allowed, value))) return undefined;
  if (rule.number === true && isNumberFor(rule, value)) return undefined;
  const allowed = rule.oneOf?.length > 0 ? [`one of ${rule.oneOf.map(shown).join(', ')}`] : [];
  return `must be ${[...allowed, ...(rule.number === true ? [numberWords(rule)] : [])].join(', or ')}`;
}

/** Whether `value`, unless it is a text, has one of each of the `names`. */
const holdsEach = (names, value) => isText(value) || names.every((either) => either.some((name) => isGiven(value[name])));

/** Whether `value` settles a question that needs `enough`: a list of a length, an object with some of its keys, or one value. */
export function isEnough(enough, value) {
  if (!isGiven(value)) return false;
  if (enough?.items !== undefined) return Array.isArray(value) && value.length === enough.items;
  if (enough?.holds !== undefined) return holdsEach(enough.holds, value);
  return enough?.value === undefined || isDeepStrictEqual(enough.value, value);
}
