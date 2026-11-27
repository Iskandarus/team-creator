import { FORM_LINE, formLineOf, git, removeTempFolders, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { EDIT_BRANCH, buildAndPropose, editSpec, mergedProject } from '../edit/support.mjs';

after(removeTempFolders);

test('TC-form-check-without-board-05 the edit proposal of a team with no board reports its form check the same way', () => {
  const { repo } = mergedProject(specOf('go-cli'));

  const { built, proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const result = JSON.parse(proposed.stdout.split('\n').find((line) => line.startsWith('{')));
  assert.equal(result.form, 'clean');
  const opened = pulls();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].head, EDIT_BRANCH);
  assert.ok(opened[0].body.split('\n').includes(`${FORM_LINE}clean.`), formLineOf(opened[0].body));
  assert.deepEqual(JSON.parse(git(['show', `${EDIT_BRANCH}:autopilot.config.json`], repo)).project, { owner: 'example' });
});
