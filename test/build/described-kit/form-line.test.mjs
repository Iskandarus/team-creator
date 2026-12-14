import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proposalBody } from '../../../build/render/body.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { shippedProfile } from '../../setup/kit-profile/support.mjs';
import { RAW_VARIANTS, VARIANTS, teamOn } from '../kit-profile/support.mjs';

const CHECK = 'node scripts/check-repo-form.mjs';

/** A fork whose form check is the line `run`, held by the file of the default check. */
function forkRunning(run) {
  const raw = shippedProfile({ source: 'https://example.com/kit.git', pin: { tag: 'v3' } });
  return validProfile({ ...raw, capabilities: { ...raw.capabilities, formCheck: { commands: [{ run, held: 'scripts/check-repo-form.mjs' }] } } });
}

const asked = (run) => proposalBody({ spec: RAW_VARIANTS.bot, build: {}, form: 'clean', profile: forkRunning(run) }).split('\n').filter((line) => line.startsWith('- The settings do not allow '));
const settings = (run) => teamOn(VARIANTS.bot, forkRunning(run)).get('.claude/settings.json');

test('TC-described-kit-09 a form check of two commands is named as one the settings do not allow, and the settings stay the same', () => {
  const two = `${CHECK} && node scripts/extra.mjs`;
  const strict = `${CHECK} --strict`;

  assert.deepEqual(asked(two), [`- The settings do not allow \`${two}\` by themselves: an agent asks before it runs it.`]);
  assert.deepEqual(asked(strict), []);
  assert.equal(settings(two), settings(strict));
});

test('a form check whose later words mean something to a shell is named too', () => {
  for (const tail of ['; node extra.mjs', '| tee', '$HOME', '> out', '*']) assert.equal(asked(`${CHECK} ${tail}`).length, 1, tail);
});
