import { specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

const withAreaPaths = (spec, paths) => ({ ...spec, checks: { ...spec.checks, areas: spec.checks.areas.map((area, index) => (index === 0 ? { ...area, paths } : area)) } });

test('an area that covers a whole folder of another role is refused by its field and names that role', () => {
  for (const [name, paths, role] of [['worked-example', ['app/', 'docs/'], 'docs'], ['worked-example', ['app/', 'docs/design/'], 'design'], ['go-cli', ['cmd/', 'internal/', 'docs/'], 'docs']]) {
    assert.throws(() => validSpec(withAreaPaths(specOf(name), paths)), (error) => error instanceof SpecError && error.message.includes('checks.areas[0].paths') && error.message.includes(`roles.${role}`), `${name} ${paths}`);
  }
});

test('an area keeps its own role\'s folders and a doc folder inside another role that its tests open', () => {
  assert.doesNotThrow(() => validSpec(specOf('worked-example')));
  assert.doesNotThrow(() => validSpec(withAreaPaths(specOf('worked-example'), ['app/', 'docs/design/system/', 'docs/design/screens/'])));
  assert.doesNotThrow(() => validSpec(specOf('go-cli')));
});
