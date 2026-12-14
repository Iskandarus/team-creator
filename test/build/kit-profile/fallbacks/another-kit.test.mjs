import { OF_ITS_OWN, VARIANTS, emptySections, profileWith, profileWithout, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { sectionOf, specOf } from '../../../support.mjs';

const profileOwning = (key) => profileWith({ capabilities: { [key]: OF_ITS_OWN } });

test('the rounds of a task are counted by the Lead only when the kit lacks the review', () => {
  const rounds = (profile) => /`- rounds:`[^,]*/.exec(teamOn(VARIANTS.bot, profile).get('docs/workflow/autopilot/run-journal.md'))[0];

  assert.equal(rounds(shippedProfile()), '`- rounds:` (written by `round`)');
  assert.equal(rounds(profileWithout(['review'])), '`- rounds:` (counted by the Lead)');
  assert.equal(rounds(profileOwning('review')), '`- rounds:`');
});

test('a project with no checks on a kit with a form check of its own is not said to have none', () => {
  const spec = specOf('go-cli');
  const team = teamOn(validSpec({ ...spec, checks: { ...spec.checks, areas: [] } }), profileOwning('formCheck'));
  const bullets = sectionOf(team.get('CLAUDE.md'), 'Checks').split('\n').filter((line) => line.startsWith('- '));

  assert.deepEqual(bullets, ["- The kit's form check is the only check the project has yet: the author and the reviewer read a change against the other rules of this file."]);
  assert.deepEqual(emptySections(team), []);
});
