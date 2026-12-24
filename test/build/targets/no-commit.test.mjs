import { branchesOf, emptyRepo, ghCalls, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { propose } from '../../../build/propose.mjs';
import { claudeCode } from '../../../build/render/targets/claude-code.mjs';
import { editSpec, mergedProject } from '../../edit/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';
import { NOTES, NOTES_FILE, addToRecord, stateOf, writeForTargets } from './support.mjs';

after(removeTempFolders);

const lineFor = (paths) => `Files of the team that belong to no commit: ${paths.join(', ')}. Nothing was committed.\n`;

/** Lists `paths` in the build record of `repo`, proposes the team and asserts that it refuses over them and touches nothing. */
function refusesOver(repo, paths) {
  addToRecord(repo, new Map(paths.map((path) => [path, `# ${path}\n`])));
  const before = stateOf(repo);
  const { env, log } = setupEnvironment();

  const run = runPropose(repo, env);

  assert.deepEqual([run.status, run.stdout, run.stderr], [1, '', lineFor(paths)]);
  assert.deepEqual(stateOf(repo), before);
  assert.deepEqual(branchesOf(repo), ['main']);
  assert.equal(before.staged, '');
  assert.deepEqual(ghCalls(log), []);
}

for (const paths of [['AGENTS.md'], ['AGENTS.md', 'notes/team.md']]) {
  test(`TC-render-targets-05 a built team with ${paths.join(' and ')} in no commit is not proposed`, () => {
    const { repo } = projectWithOrigin();
    assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

    refusesOver(repo, paths);
  });
}

test('TC-render-targets-05 a target with no commit of its own stops the proposal over its file', () => {
  const repo = emptyRepo();
  writeForTargets(repo);
  const before = stateOf(repo);

  assert.throws(() => propose(repo, 'main', { targets: [claudeCode, { ...NOTES, newCommits: [] }] }), { message: `Files of the team that belong to no commit: ${NOTES_FILE}. Nothing was committed.` });

  assert.deepEqual(stateOf(repo), before);
  assert.deepEqual(branchesOf(repo), ['main']);
});

test('TC-render-targets-06 an edit with AGENTS.md in no commit is not proposed', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  assert.equal(runBuild(editSpec(), repo).status, 0);

  refusesOver(repo, ['AGENTS.md']);
});
