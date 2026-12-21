import { git, removeTempFolders } from '../../../support.mjs';
import { MINE, PUT_BACK, assertStopped, foundIn, noFound, ownedProject, savingAfterInstall, savingAtTasks, textsIn, wholeKit } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { forkSpec as describedFork, mergedTeam } from '../../../build/described-kit/support.mjs';
import { GO, installing, textAt } from '../../command-kit/instructions/support.mjs';
import { commandProfile } from '../../command-kit/support.mjs';
import { forkKit } from '../../kit-check/named-kit.mjs';
import { listedTasks } from '../../kit-task-list/support.mjs';
import { forkSpec, markKit, namedSetup } from '../../named-kit/support.mjs';
import { mergedProject, runSetup } from '../../support.mjs';
import { CHECK, HOOK, LOOP, NOTES, REMOVED, TASKS, WROTE_OVER, branchesOf, copiedProject, headOf, holding } from '../support.mjs';

after(removeTempFolders);

const MINE_TOO = '# Mine too\n';
const NO_TASKS = `The setup stopped: git add failed: fatal: no tasks today${REMOVED}`;

/** The team on its own installer's kit that names the line of a task, docs/notes.md left unmarked. */
function commandProject() {
  const kit = wholeKit();
  const { capabilities } = commandProfile(kit);
  const project = ownedProject(kit, { capabilities: { ...capabilities, tasks: listedTasks() } });
  git(['update-index', '--no-assume-unchanged', '--', NOTES], project.repo);
  git(['restore', '--', NOTES], project.repo);
  return project;
}

const manifestProject = () => holding(mergedTeam(describedFork(forkKit((tree) => markKit(tree, '', { files: { 'tasks.md': '- [ ] one\n' } })), { tasks: listedTasks() })), { [NOTES]: '# Notes\n' });

const WAYS = [
  ['a kit installed by its manifest', manifestProject, namedSetup, 'tasks.md', []],
  ['a copied kit', () => copiedProject({ [NOTES]: '# Notes\n' }), namedSetup, TASKS, []],
  ["a kit's own installer", commandProject, () => installing({}), 'tasks.md', GO],
];

for (const [name, prepared, faked, tasks, args] of WAYS) {
  test(`TC-flagged-bytes-copy-05 (a) what the owner saved in a file they marked after the install stays in its place with its mark when the setup is undone, and what they saved in a file with no mark is kept: ${name}`, async () => {
    const { repo } = prepared();
    const before = [branchesOf(repo), textAt(repo, 'README.md')];
    const fake = savingAtTasks(faked(), tasks, [NOTES, MINE], ['README.md', MINE_TOO]);

    const run = await runSetup(repo, fake.env, args);

    const folder = foundIn(repo);
    assertStopped(run, NO_TASKS, PUT_BACK('README.md', folder));
    assert.deepEqual(textsIn(folder), { 'README.md': MINE_TOO });
    assert.deepEqual([branchesOf(repo), textAt(repo, 'README.md')], before);
    assert.equal(headOf(repo), 'main');
    assert.equal(textAt(repo, NOTES), MINE);
    assert.equal(git(['ls-files', '-v', '--', NOTES], repo), `h ${NOTES}`);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

const OVER = [
  ['a kit installed by its manifest', HOOK, () => holding(mergedProject(forkSpec(forkKit())), { [HOOK]: 'theirs\n' })],
  ['a copied kit', LOOP, () => copiedProject()],
];

for (const [name, path, prepared] of OVER) {
  test(`TC-flagged-bytes-copy-05 (b) what the owner saved in a file of the kit that main tracks, right after the install wrote it, and marked is theirs and stays: ${name}`, async () => {
    const { repo } = prepared();
    const before = branchesOf(repo);

    const run = await runSetup(repo, savingAfterInstall(namedSetup(), [path, MINE]).env);

    assertStopped(run, WROTE_OVER(path));
    noFound(repo);
    assert.deepEqual([branchesOf(repo), headOf(repo)], [before, 'main']);
    assert.equal(textAt(repo, path), MINE);
    assert.equal(git(['ls-files', '-v', '--', path], repo), `h ${path}`);
  });
}

test('what the owner saved in a new file of a copied kit is kept when the setup is undone', async () => {
  const { repo } = copiedProject({ [NOTES]: '# Notes\n' });
  const saving = savingAtTasks(savingAfterInstall(namedSetup(), [CHECK, MINE], true), TASKS, [NOTES, MINE], ['README.md', MINE_TOO]);

  const run = await runSetup(repo, saving.env);

  const folder = foundIn(repo);
  assertStopped(run, NO_TASKS, PUT_BACK(`${CHECK}, README.md`, folder));
  assert.deepEqual(textsIn(folder), { [CHECK]: MINE, 'README.md': MINE_TOO });
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
});
