// Reads the kit a team spec names: its source and a tag, refusing a source that holds a password or an https user name, or is no plain git address, and a ref that is not a tag name.

import { SECRET_PROBLEM, object, refuse } from './fields.mjs';

const ADDRESS = /^(?:(?:https|ssh|git|file):\/\/(?:(?!-)[^\s/@]*@)?(?!-)[^\s/@]*\/\S*|[\w.][\w.-]*@[\w.][\w.-]*:[^\s:]\S*)$/;
const USER_INFO = /^(\w+):\/\/(.*)@/;
const TAG = /^[A-Za-z0-9_][A-Za-z0-9_.+/-]*$/;

function holdsPassword(source) {
  const [, scheme, user] = USER_INFO.exec(source) ?? [];
  return user !== undefined && (user.includes(':') || scheme === 'https');
}

/** `value` when it is a git address with no password and no https user; else `stop` is called with `field` and the problem. */
export function gitAddress(value, field, stop = refuse) {
  if (typeof value === 'string' && holdsPassword(value)) stop(field, SECRET_PROBLEM);
  if (typeof value !== 'string' || !ADDRESS.test(value)) stop(field, 'is not a git address: https, ssh, git or file, or user@host:path');
  return value;
}

/** `value` when it is a tag name; else `stop` is called with `field` and the problem. */
export function tagName(value, field, stop = refuse) {
  if (typeof value !== 'string' || !TAG.test(value) || value.includes('..') || value.endsWith('/')) stop(field, 'is not a tag name');
  return value;
}

/** The kit of the spec as `{source, ref}`, or null when the spec names none and the team takes the owner's kit. */
export function specKit(value) {
  if (value === undefined) return null;
  object(value, 'kit', ['source', 'ref'], ['source', 'ref']);
  return { source: gitAddress(value.source, 'kit.source'), ref: tagName(value.ref, 'kit.ref') };
}
