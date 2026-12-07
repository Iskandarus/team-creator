import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportedNames, objectKeys, stringValues } from '../../../setup/kit-check/scan.mjs';

const MODULE = [
  '#!/usr/bin/env node',
  "// export function commented() {}",
  '/* export const blocked = 1; */',
  "const url = 'https://example.com/a'; export const afterUrl = 1;",
  'const pattern = /["\'`]\\/export const inRegex/g;',
  'export const afterRegex = `a ${ { b: `c ${"}"}` }.b } d`;',
  'export async function* walk() {}',
  'export class Shape {}',
  'function local() {}',
  'export { local as renamed, afterUrl as again };',
  "export * as space from './space.mjs';",
  'export default local;',
].join('\n');

test('the export scan finds declarations, export lists and re-exports, and nothing in comments, strings or patterns', () => {
  assert.deepEqual([...exportedNames(MODULE)].sort(), ['Shape', 'afterRegex', 'afterUrl', 'again', 'default', 'renamed', 'space', 'walk']);
});

const STEPS = [
  '// const steps = { fake };',
  'const steps = {',
  '  start,',
  "  'test-take': async (context, args) => take(context, { args, nested: { deep: 1 } }),",
  '  /* gone, */',
  '  async round(context) { return { ok: true }; },',
  '  "done-here": () => [1, 2],',
  '  get,',
  '  ...others,',
  '};',
  'const later = { notAStep: 1 };',
].join('\n');

test('the object scan finds the top keys of the named object only', () => {
  assert.deepEqual([...objectKeys(STEPS, 'steps')], ['start', 'test-take', 'round', 'done-here', 'get']);
  assert.deepEqual([...objectKeys(STEPS, 'missing')], []);
});

test('the string scan finds whole literals and plain templates, and none in comments', () => {
  const values = stringValues("if (mode === 'update') run(`install`, \"a update b\", `x ${y}`); // 'remove'\n");
  assert.ok(values.has('update'));
  assert.ok(values.has('install'));
  assert.ok(!values.has('remove'));
  assert.ok(values.has('a update b'));
});
