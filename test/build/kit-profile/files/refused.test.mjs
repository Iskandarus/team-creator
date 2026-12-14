import { VARIANTS, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SpecError } from '../../../../build/spec/fields.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { loop } from '../own-words/support.mjs';

const NO_COMMAND = { ...VARIANTS.bot, checks: { ...VARIANTS.bot.checks, always: [{ name: 'tests' }] } };

const refusalOn = (profile) => {
  try {
    teamOn(NO_COMMAND, profile);
  } catch (error) {
    assert.ok(error instanceof SpecError, error.stack);
    return error.message;
  }
  return null;
};

test('TC-kit-own-files-06 a check with no command is refused in the words of the spec on a kit without the configuration file', () => {
  assert.equal(refusalOn(loop()), 'team spec: checks.always[0].run must be a list that is not empty.');
});

test('TC-kit-own-files-06 a check with no command is refused by the name of the configuration file on the default kit', () => {
  assert.equal(refusalOn(shippedProfile()), 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: checks.always[0].run must be a list that is not empty.');
});
