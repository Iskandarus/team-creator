import { HOOK_TEXT, NO_HOOKS, PRE_COMMIT, modesAt, withFileMode } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam, specOn } from '../../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../../support.mjs';
import { commandKit, commandSetup, commandSpec, mergedWithEnv } from '../../command-kit/support.mjs';
import { treeKit } from '../../copied-into/support.mjs';
import { runSetup } from '../../support.mjs';
import { BRANCH, namedSetup } from '../support.mjs';

after(removeTempFolders);

const GO = ['--run-installer'];
const LOOP = 'loop.sh';
const TASKS = 'tasks.md';

/** Sets up `project` with `fake`; answers the modes the kit commit holds at the hook and at the files that are no hooks. */
async function hookModes({ repo }, fake, args) {
  const result = await runSetup(repo, fake.env, args);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['status', '--porcelain'], repo), '');
  const modes = modesAt(repo, BRANCH);
  return [PRE_COMMIT, ...Object.keys(NO_HOOKS)].map((path) => modes.get(path));
}

/** The team on a copied kit that holds the hook and the files that are no hooks, those of `running` at 100755. */
function copiedProject(running) {
  const kit = treeKit({ [LOOP]: HOOK_TEXT, [TASKS]: '- [ ] one\n', [PRE_COMMIT]: HOOK_TEXT, ...NO_HOOKS }, running);
  return withFileMode(mergedTeam(specOn(kit, { install: { way: 'copy', files: [LOOP, TASKS, '.githooks/'] } })));
}

/** The stand-in installer that writes the hook and the files that are no hooks, which its kit's tree does not hold. */
const installerOfHooks = () => commandSetup({ KIT_INSTALL_EXTRA: JSON.stringify({ [PRE_COMMIT]: HOOK_TEXT, ...NO_HOOKS }) });

for (const [name, running] of [["(a), (d) at 100755 in the kit's tree", [LOOP, PRE_COMMIT]], ["(b), (d) at 100644 in the kit's tree", [LOOP]]]) {
  test(`TC-hooks-executable-03 a copied kit's hook is committed at 100755 and the files beside it that are no hooks at 100644: ${name}`, async () => {
    assert.deepEqual(await hookModes(copiedProject(running), namedSetup()), ['100755', '100644', '100644']);
  });
}

for (const [name, fileMode] of [['core.fileMode false', 'false'], ['core.fileMode true', 'true']]) {
  test(`TC-hooks-executable-03 (c), (d) a hook a kit's own installer makes is committed at 100755 and the files beside it that are no hooks at 100644, with ${name}`, async () => {
    const project = withFileMode(mergedWithEnv(commandSpec(commandKit())), fileMode);

    assert.deepEqual(await hookModes(project, installerOfHooks(), GO), ['100755', '100644', '100644']);
  });
}

test("a hook the project tracks at 100644 that a kit's own installer changed keeps its mode in the kit commit", async () => {
  const project = withFileMode(mergedWithEnv(commandSpec(commandKit())));
  commitFiles(project.repo, { [PRE_COMMIT]: '#!/bin/sh\necho mine\n' }, 'Keep a hook of my own');

  assert.deepEqual(await hookModes(project, installerOfHooks(), GO), ['100644', '100644', '100644']);
  assert.equal(git(['show', `${BRANCH}:${PRE_COMMIT}`], project.repo), HOOK_TEXT.trim());
});
