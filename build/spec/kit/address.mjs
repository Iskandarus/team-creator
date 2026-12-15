// The readers of where a kit is: a git address with no password, no https user name and no character a shell or a web address reads as something else, a tag name and the hash of a commit.

import { SECRET_PROBLEM, refuse } from '../fields.mjs';

const ADDRESS = /^(?:(?:https|ssh|git|file):\/\/(?:(?!-)[^\s/@]*@)?(?!-)[^\s/@]*\/\S*|[\w.][\w.-]*@[\w.][\w.-]*:[^\s:]\S*)$/;
const BARRED = /[`$();|&<>"'\\?#]/;
const USER_INFO = /^(\w+):\/\/(.*)@/;
const TAG = /^[A-Za-z0-9_][A-Za-z0-9_.+/-]*$/;
const COMMIT = /^[0-9a-f]{40}$/;

function holdsPassword(source) {
  const [, scheme, user] = USER_INFO.exec(source) ?? [];
  return user !== undefined && (user.includes(':') || scheme === 'https');
}

/** `value` when it is a git address with no password and no https user; else `stop` is called with `field` and the problem. */
export function gitAddress(value, field, stop = refuse) {
  if (typeof value === 'string' && holdsPassword(value)) stop(field, SECRET_PROBLEM);
  if (typeof value !== 'string' || !ADDRESS.test(value) || BARRED.test(value)) stop(field, 'is not a git address: https, ssh, git or file, or user@host:path');
  return value;
}

/** `value` when it is a tag name; else `stop` is called with `field` and the problem. */
export function tagName(value, field, stop = refuse) {
  if (typeof value !== 'string' || !TAG.test(value) || value.includes('..') || value.endsWith('/')) stop(field, 'is not a tag name');
  return value;
}

/** `value` when it is the whole hash of a commit; else `stop` is called with `field` and the problem. */
export function commitHash(value, field, stop = refuse) {
  if (typeof value !== 'string' || !COMMIT.test(value)) stop(field, 'is not a commit: 40 hex digits');
  return value;
}
