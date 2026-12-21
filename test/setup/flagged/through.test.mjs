import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { BUG, CONFIG, HOOK, LINE, NOTES, branchesOf, copiedProject, flag, flaggedState, headOf, holding } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { forkKit } from '../kit-check/named-kit.mjs';
import { mergedOn } from '../copied-kit/support.mjs';
import { fakeKit } from '../kit-check/support.mjs';
import { BRANCH, LOCK, forkSpec, namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, mergedProject, runSetup, specOf } from '../support.mjs';

after(removeTempFolders);

const ASSUME = '--assume-unchanged';
const MINE = () => 'mine\n';
const BLANK_LINES = (text) => `${text}\n\n`;

let fork;
const forkedProject = (files) => holding(mergedProject(forkSpec(fork ??= forkKit())), files);

const opened = (fake) => ghCalls(fake.log).filter((call) => call.startsWith('pr create')).length;

/** Runs the setup of `repo` and holds it to leaving its flagged `paths`, the modes, the index and the flags as they were; answers the run. */
async function runLeaving(repo, fake, paths, status) {
  const before = flaggedState(repo, paths);

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, status, run.stdout + run.stderr);
  assert.equal(headOf(repo), 'main');
  assert.deepEqual(flaggedState(repo, paths), before);
  assert.deepEqual(fake.left(), []);
  return run;
}

const UNTOUCHED = [
  ['(a) an assume-unchanged note beside a copied kit', () => copiedProject({ [NOTES]: '# Notes\n' }), ASSUME, []],
  ['(b) a skip-worktree note and an assume-unchanged seed on disk beside a manifest kit', () => forkedProject({ [NOTES]: '# Notes\n' }), '--skip-worktree', [BUG]],
];

for (const [name, prepared, mark, seeds] of UNTOUCHED) {
  test(`TC-flagged-kit-paths-01 a setup goes through beside flagged files it does not write and leaves them as they were: ${name}`, async () => {
    const { repo } = prepared();
    flag(repo, NOTES, mark, () => '# Mine\n');
    for (const path of seeds) flag(repo, path, ASSUME, (text) => `${text}A line of mine.\n`);
    const fake = namedSetup();

    await runLeaving(repo, fake, [NOTES, ...seeds], 0);

    assert.equal(opened(fake), 1);
    const changed = git(['diff', '--name-only', 'main', BRANCH], repo).split('\n');
    assert.deepEqual(changed.filter((path) => [NOTES, ...seeds].includes(path)), []);
  });
}

const recordOf = (repo) => readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json'), 'utf8');

/** Runs the first setup of `project` with no origin, so that its branch is made and not pushed, and gives origin back. */
async function unpushed({ repo, origin }, fake) {
  git(['remote', 'remove', 'origin'], repo);
  const first = await runSetup(repo, fake.env);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  git(['remote', 'add', 'origin', origin], repo);
}

test('TC-flagged-kit-paths-04 a second run over flagged files of the kit: (a) pushes the branch the first run made and opens its pull request', async () => {
  const project = forkedProject({ [HOOK]: 'theirs\n' });
  const { repo, origin } = project;
  const fake = namedSetup();
  await unpushed(project, fake);
  flag(repo, HOOK, ASSUME, MINE);
  flag(repo, CONFIG, ASSUME, BLANK_LINES);

  await runLeaving(repo, fake, [HOOK, CONFIG], 0);

  assert.equal(git(['--git-dir', origin, 'rev-parse', BRANCH], repo), git(['rev-parse', BRANCH], repo));
  assert.equal(opened(fake), 1);
});

test('TC-flagged-kit-paths-04 a second run over flagged files of the kit: (b) says that the kit is on main already', async () => {
  const { repo } = forkedProject({ [NOTES]: '# Notes\n' });
  const fake = namedSetup();
  assert.equal((await runSetup(repo, fake.env)).status, 0);
  git(['merge', '-q', '--ff-only', BRANCH], repo);
  flag(repo, HOOK, ASSUME, MINE);
  flag(repo, CONFIG, ASSUME, BLANK_LINES);
  flag(repo, LOCK, ASSUME);
  const before = opened(fake);

  const run = await runLeaving(repo, fake, [HOOK, CONFIG, LOCK], 0);

  assert.ok(lines(run.stdout).includes(`The kit is on main already: ${LOCK} is committed there.`), run.stdout);
  assert.equal(opened(fake), before);
});

test('TC-flagged-kit-paths-04 a second run over flagged files of the kit: (c) stops where it would install the recorded default kit again', async () => {
  const kit = fakeKit('v10');
  const project = holding(mergedOn(specOf('go-cli'), kit.url), { [HOOK]: 'theirs\n' });
  const { repo } = project;
  const fake = namedSetup({ standIn: kit.url });
  await unpushed(project, fake);
  git(['branch', '-q', '-D', BRANCH], repo);
  flag(repo, HOOK, ASSUME, MINE);
  const before = [branchesOf(repo), recordOf(repo), ghCalls(fake.log)];

  const run = await runLeaving(repo, fake, [HOOK], 1);

  assert.equal(lines(run.stderr).at(-1), LINE(HOOK), run.stderr);
  assert.deepEqual([branchesOf(repo), recordOf(repo), ghCalls(fake.log)], before);
  assert.equal(branchesOf(repo), `main ${project.main}`);
});
