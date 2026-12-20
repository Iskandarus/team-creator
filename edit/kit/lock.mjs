// What the project's kit lock says of its kit, printed only as far as it is safe: an address with no credential and a tag name.

import { gitAddress, tagName } from '../../build/spec/kit/address.mjs';
import { isOwnersKit } from '../../setup/kit-check/named.mjs';

const refused = () => {
  throw new Error('refused');
};

const LONGEST = 200;
const PRINTABLE = /^[\x20-\x7e]*$/;

function safely(read, value) {
  try {
    if (typeof value === 'string' && (value.length > LONGEST || !PRINTABLE.test(value))) return null;
    return read(value, 'lock', refused);
  } catch {
    return null;
  }
}

function parsed(text) {
  try {
    const lock = JSON.parse(text);
    return lock !== null && typeof lock === 'object' && !Array.isArray(lock) && typeof lock.source === 'string' && lock.source !== '' ? lock : null;
  } catch {
    return null;
  }
}

/** The kit a tracked lock names: `default`, `other` with its source and tag, `unusable` or `unreadable`; `null` with no tracked lock. */
export function kitLockOf(lockText) {
  if (lockText === null) return null;
  const lock = parsed(lockText);
  if (lock === null) return { kind: 'unreadable' };
  if (isOwnersKit(lock.source)) return { kind: 'default' };
  const source = safely(gitAddress, lock.source);
  const tag = safely(tagName, lock.tag);
  return source !== null && tag !== null ? { kind: 'other', source, tag } : { kind: 'unusable', source, tag };
}
