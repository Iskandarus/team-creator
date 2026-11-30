// The roots, the home and the escaped-path assertion the tests of a crashed form check's reason share.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withoutMachinePaths } from '../../../build/form/reason.mjs';

export { withoutMachinePaths };

export const SPACED_ROOT = String.raw`C:\Users\John Smith\work\csv tidy`;
export const PLAIN_ROOT = String.raw`D:\work\proj`;
export const NOBODY = '/home/nobody';

const LEAKS = /jdoe|iskan|jo\\|John|Smith/;
const singleFormOf = (text) => text.replace(/\\+/g, '\\');

/** One example of an escaped path: its cut, no backslash or user name left, and unless `single` is false the same cut of its single form. */
export function assertEscaped([text, cut, root = PLAIN_ROOT, home = NOBODY], { single = true } = {}) {
  const form = withoutMachinePaths(text, root, home);

  assert.equal(form, cut);
  if (single) assert.equal(withoutMachinePaths(singleFormOf(text), root, home), form);
  assert.ok(!form.includes('\\'), form);
  assert.doesNotMatch(form, LEAKS);
}

export const testEscaped = (id, examples) => {
  for (const example of examples) test(`${id} ${example[0]} with home ${example[3] ?? NOBODY}`, () => assertEscaped(example));
};
