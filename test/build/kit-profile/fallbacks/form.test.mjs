import { VARIANTS, emptySections, profileWithout, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { sectionOf, specOf } from '../../../support.mjs';

const specWith = (changes) => {
  const spec = specOf('go-cli');
  return validSpec({ ...spec, checks: { ...spec.checks, ...changes.checks }, form: changes.form });
};
const claudeOf = (spec, profile) => teamOn(spec, profile).get('CLAUDE.md');
const linesOf = (text, start) => text.split('\n').filter((line) => line.startsWith(start));
const everyPullRequest = (spec, profile) => linesOf(sectionOf(claudeOf(spec, profile), 'Checks'), '- Every pull request:');

test('TC-kit-fallbacks-03 a kit with no form check leaves the checks of every pull request to the spec', () => {
  const always = specWith({ checks: { always: [{ run: ['go', 'vet', './...'] }] } });

  assert.deepEqual(everyPullRequest(specWith({}), profileWithout(['formCheck'])), []);
  assert.deepEqual(everyPullRequest(always, profileWithout(['formCheck'])), ['- Every pull request: `go vet ./...`.']);
  assert.deepEqual(everyPullRequest(always, shippedProfile()), ['- Every pull request: `node scripts/check-repo-form.mjs`, `go vet ./...`.']);
});

test('a team with no check at all says who reads the change', () => {
  const team = teamOn(specWith({ checks: { areas: [] } }), profileWithout(['formCheck']));

  assert.deepEqual(emptySections(team), []);
  assert.deepEqual(linesOf(sectionOf(team.get('CLAUDE.md'), 'Checks'), '- '), ['- The project has no checks of its own yet: the author and the reviewer read a change against the rules of this file.']);
});

test('a kit with no configuration file has one bullet for each exemption of the spec and none without them', () => {
  const exempt = (form) => linesOf(claudeOf(specWith({ form }), profileWithout(['config'])), '- **Exempt');

  assert.deepEqual(exempt({}), []);
  assert.deepEqual(exempt({ exemptions: [
    { rules: ['file-length', 'non-ascii'], path: 'internal/testdata/', reason: 'sample files kept as they were found' },
    { rules: ['task-ref'], name: '^CHANGES', reason: 'the releases name their tasks' },
  ] }), [
    '- **Exempt from the form rules:** `internal/testdata/` (file-length, non-ascii): sample files kept as they were found.',
    '- **Exempt from the form rules:** files named `^CHANGES` (task-ref): the releases name their tasks.',
  ]);
  assert.deepEqual(linesOf(claudeOf(VARIANTS.chat, profileWithout(['config'])), '- **The form limits'), ["- **The form limits are this project's own**: at most 1400 lines a file, 60 files a folder and characters up to code point 1114111. A new file stays well under them, and a file past them is split by meaning."]);
});

test('TC-kit-fallbacks-05 the exemption of a folder alone says so', () => {
  const spec = { ...VARIANTS.bot, form: { ...VARIANTS.bot.form, exemptions: [
    { rules: ['folder-size'], path: 'app/', exact: true, reason: 'one folder per screen' },
    { rules: ['folder-size'], path: 'lib/', reason: 'made by a tool' },
  ] } };

  assert.deepEqual(linesOf(claudeOf(spec, profileWithout(['config'])), '- **Exempt'), [
    '- **Exempt from the form rules:** `app/` itself, not what is under it (folder-size): one folder per screen.',
    '- **Exempt from the form rules:** `lib/` (folder-size): made by a tool.',
  ]);
});

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-kit-fallbacks-06 the fixer of a team with no form check keeps to the files of its list, channel ${variant}`, () => {
    const fixer = teamOn(spec, profileWithout(['formCheck'])).get('.claude/agents/fixer.md');

    assert.deepEqual(linesOf(sectionOf(fixer, 'Never'), '- Change a file'), ['- Change a file the list does not name.']);
    assert.ok(sectionOf(fixer, 'What you do').includes('Skip a fix that a form rule would carry into a file the list does not name, and name that file.'));
  });
}
