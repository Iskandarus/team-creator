import { specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { recordedHashes } from '../kit-profile/default-team.mjs';
import { NOTES, NOTES_FILE, TARGETS, sha256 } from './support.mjs';

const RECORDED = Object.entries(recordedHashes()['specs/go-cli.json']);
const NOTES_TEXT = 'core (cmd/, internal/): the command, its packages and their tests\ndocs (docs/): the README, the usage and the decision records\n';

const teamFor = (options) => teamFiles(validSpec(specOf('go-cli')), { aside: true, ...options });
const hashesOf = (files) => [...files].map(([path, text]) => [path, sha256(text)]);

test('TC-render-targets-01 a second target adds its own file and leaves every recorded one as it is, in the recorded order', () => {
  const files = teamFor({ targets: TARGETS });

  assert.equal(files.get(NOTES_FILE), NOTES_TEXT);
  assert.deepEqual(hashesOf(files).filter(([path]) => path !== NOTES_FILE), RECORDED);
});

test('TC-render-targets-01 with no targets named the files are the recorded ones alone', () => {
  assert.deepEqual(hashesOf(teamFor()), RECORDED);
});

test('TC-render-targets-01 every target is handed the same model', () => {
  const given = [];
  const listening = (name) => ({ ...NOTES, name, files: (model) => given.push(model) && NOTES.files(model) });

  teamFor({ targets: [listening('one'), listening('two')] });

  assert.equal(given.length, 2);
  assert.equal(given[0], given[1]);
  assert.deepEqual(given[0].roles.map(({ name }) => name), ['core', 'docs']);
});
