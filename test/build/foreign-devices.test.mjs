import { specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

const withNotTaken = (spec, choice) => ({ ...spec, notTaken: [...(spec.notTaken ?? []), { choice, reason: 'the app runs only on Windows' }] });

test('a choice not taken that names an emulator or a simulator, in a project with no emulator check, is refused by its field', () => {
  for (const choice of ['A phone or emulator tester', 'An iPhone simulator tester']) {
    assert.throws(() => validSpec(withNotTaken(specOf('go-cli'), choice)), (error) => error instanceof SpecError && error.message.includes('notTaken[1].choice') && /emulator or a simulator/.test(error.message), choice);
  }
});

test('a spec that checks on an emulator may name it, and a phone tester not taken is said without one', () => {
  assert.doesNotThrow(() => validSpec(specOf('worked-example')));
  assert.doesNotThrow(() => validSpec(withNotTaken(specOf('go-cli'), 'A phone tester')));
});

test('a tester level named for a kind of device rather than the platform it checks is refused by its field', () => {
  const spec = specOf('worked-example');
  for (const level of ['device-emulator', 'device-simulator']) {
    const testers = { ...spec.testers, 'qa-mobile': { ...spec.testers['qa-mobile'], level } };
    assert.throws(() => validSpec({ ...spec, testers }), (error) => error instanceof SpecError && error.message.includes('testers.qa-mobile.level') && /device-android/.test(error.message), level);
  }
});
