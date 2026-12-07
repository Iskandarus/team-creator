import { git, lines, mergedProject, runSetup } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { BRANCH, LOCK, addMovedCommit, forkSpec, moveTagAfterFetch, namedSetup, useKitHooks } from './support.mjs';

after(removeTempFolders);

const branchesOf = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n');

const statusOf = (repo) => git(['status', '--porcelain', '--untracked-files=all'], repo);

/** The last stderr line of a setup stopped by its guard at an installed lock whose commit is `moved`, after the note on the branch `branchNote`. */
const guardLine = (kit, moved, branchNote) => `the kit at v3 of ${kit.url} moved after its check (checked ${kit.commit}, now ${moved}); ${branchNote}`;

const GUARD_UNDO = [
  ['the branch removed', false, `the branch ${BRANCH} was removed, and a second run checks the kit again`, ['main']],
];

for (const [name, , branchNote, branches] of GUARD_UNDO) {
  test(`the setup stops and undoes its branch when the installed lock names a commit other than the checked one: ${name}`, async () => {
    const marker = join(tempFolder('named-kit-marker-'), 'marker');
    const kit = forkKit();
    const moved = addMovedCommit(kit, marker, { hook: true });
    const project = mergedProject(forkSpec(kit));
    useKitHooks(project.repo);
    const fake = namedSetup({}, moveTagAfterFetch(kit, moved, 3, true));

    const result = await runSetup(project.repo, fake.env);

    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(lines(result.stderr).at(-1), guardLine(kit, moved, branchNote));
    assert.equal(existsSync(marker), false);
    assert.deepEqual(branchesOf(project.repo), branches);
    assert.equal(git(['branch', '--show-current'], project.repo), 'main');
    assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
    assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
    assert.equal(statusOf(project.repo), '');
  });
}

test("the setup installs nothing when git's own configuration would not send the source to its snapshot", async () => {
  const kit = forkKit();
  const project = mergedProject(forkSpec(kit));
  const fake = namedSetup({ standIn: kit.bare, also: [kit.url] });

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.ok(lines(result.stderr).at(-1).startsWith(`git does not send ${kit.url} to the setup's snapshot of the checked kit`), result.stderr);
  assert.deepEqual(branchesOf(project.repo), ['main']);
  assert.equal(git(['log', '--all', '--format=%H', '--', LOCK], project.repo), '');
  assert.equal(git(['rev-parse', 'main'], project.repo), project.main);
  assert.equal(statusOf(project.repo), '');
  assert.deepEqual(fake.left(), []);
});
