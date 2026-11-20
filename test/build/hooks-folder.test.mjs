import { emptyRepo, removeTempFolders, runBuild, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const WORKED = specOf('worked-example');

/** The worked example with the ops role's folders replaced by `folders`. */
const withOps = (folders) => ({ ...WORKED, roles: { ...WORKED.roles, ops: { ...WORKED.roles.ops, folders } } });

const built = (spec) => {
  const repo = emptyRepo();
  const answer = JSON.parse(runBuild(spec, repo).stdout);
  const config = JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8'));
  return { answer, config };
};

test('the build gives the kit hooks folder to the role that holds scripts/ when no role has it, and names that role', () => {
  const { answer, config } = built(withOps(['scripts/', 'ops/']));

  assert.equal(answer.hooksFolderAddedTo, 'ops');
  assert.deepEqual(config.roles.ops.folders, ['scripts/', 'ops/', '.githooks/']);
  assert.ok(config.form.owners.some(({ prefix }) => prefix === '.githooks/'));
});

test('the build adds no hooks folder when a role already has it or no role holds scripts/', () => {
  const kept = built(withOps(['scripts/', 'ops/', '.githooks/']));
  assert.equal(kept.answer.hooksFolderAddedTo, null);
  assert.deepEqual(kept.config.roles.ops.folders, ['scripts/', 'ops/', '.githooks/']);

  const none = built(withOps(['ops/']));
  assert.equal(none.answer.hooksFolderAddedTo, null);
  assert.ok(Object.values(none.config.roles).every(({ folders }) => !folders.includes('.githooks/')));
});
