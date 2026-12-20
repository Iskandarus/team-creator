import { git, removeTempFolders } from '../../support.mjs';
import { CONFIG, HOOK, LINE, MEMO, NOTES, REMOVED, TASKS, WROTE_OVER, branchesOf, copiedProject, flag, flaggedState, foldered, headOf, holding, ownersHook } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../build/git.mjs';
import { holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../setup/install/command/tracked/flags.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../setup/kit-branch.mjs';
import { forkSpec as describedFork, mergedTeam } from '../../build/described-kit/support.mjs';
import { GO, assertUndone, flagAll, installing, projectState, repoHolding, tagsIn, textAt } from '../command-kit/instructions/support.mjs';
import { RUN, commandKit, commandSpec, mergedWithEnv } from '../command-kit/support.mjs';
import { forkKit } from '../kit-check/named-kit.mjs';
import { listedTasks, refuseFirstTasks } from '../kit-task-list/support.mjs';
import { failingCommitKit, forkSpec, markKit, namedSetup, useKitHooks } from '../named-kit/support.mjs';
import { ghCalls, lines, mergedProject, runSetup } from '../support.mjs';

after(removeTempFolders);

const ownersState = (repo, paths) => ({ branches: branchesOf(repo), ...flaggedState(repo, paths) });

test("TC-unstage-flagged-index-08 a failed setup of a copied kit leaves the owner's bytes and the flag of an assume-unchanged file", async () => {
  const { repo } = copiedProject({ [NOTES]: '# Notes\n' });
  refuseFirstTasks(repo, TASKS);
  flag(repo, NOTES, '--assume-unchanged', () => '# Mine\n');
  const before = ownersState(repo, [NOTES]);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  const last = lines(run.stderr).at(-1);
  assert.ok(last.endsWith(REMOVED), run.stderr);
  assert.equal(last.includes('the setup could not'), false, last);
  assert.deepEqual(ownersState(repo, [NOTES]), before);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

for (const mark of ['--skip-worktree', '--assume-unchanged']) {
  test(`TC-unstage-flagged-index-09 a setup whose kit commit would fail leaves the owner's bytes of a configuration marked ${mark}, which it would write the board number into`, async () => {
    const { repo } = mergedProject(forkSpec(failingCommitKit()));
    useKitHooks(repo);
    flag(repo, CONFIG, mark, (text) => `${text}\n\n`);
    const before = ownersState(repo, [CONFIG]);

    const run = await runSetup(repo, namedSetup().env);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), LINE(CONFIG), run.stderr);
    assert.deepEqual(ownersState(repo, [CONFIG]), before);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

test("the undo of a failed setup leaves what the owner saved during the run into a flagged file the kit does not write", async () => {
  const { repo } = holding(mergedProject(forkSpec(forkKit())), { [NOTES]: '# Notes\n' });
  flag(repo, NOTES, '--assume-unchanged', () => '# Mine\n');
  writeFileSync(join(repo, '.git', 'hooks', 'commit-msg'), `#!/bin/sh\ngrep -q 'Point the autopilot' "$1" && exit 0\nprintf '# Saved\\n' > ${NOTES}\nexit 1\n`, { mode: 0o755 });
  const before = ownersState(repo, []);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
  assert.equal(textAt(repo, NOTES), '# Saved\n');
  assert.deepEqual(ownersState(repo, []), before);
});

test('a file of the kit the owner flags after the setup made its branch stops it before the kit is committed', async () => {
  const { repo } = holding(mergedProject(forkSpec(forkKit())), { [HOOK]: 'theirs\n' });
  ownersHook(repo, 'post-commit', `git update-index --assume-unchanged ${HOOK}`);
  const before = branchesOf(repo);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), WROTE_OVER(HOOK), run.stderr);
  assert.deepEqual([branchesOf(repo), headOf(repo), textAt(repo, HOOK)], [before, 'main', 'theirs\n']);
  assert.equal(git(['ls-files', '-v', '--', HOOK], repo), `h ${HOOK}`);
});

test("a kit's own installer that writes a file where a deleted flagged file has its folder stops the setup, which keeps that file in the index with its flag", async () => {
  const { repo } = holding(mergedWithEnv(commandSpec(commandKit())), { [MEMO]: '# Memo\n' });
  flag(repo, MEMO, '--skip-worktree');
  rmSync(join(repo, 'memos'), { recursive: true });
  const before = ownersState(repo, [MEMO]);

  const run = await runSetup(repo, installing({ KIT_INSTALL_EXTRA: { memos: 'a plain file\n' } }).env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), WROTE_OVER(MEMO), run.stderr);
  assert.deepEqual(ownersState(repo, [MEMO]), before);
  assert.equal(existsSync(join(repo, 'memos')), false);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

/** The project of the kit its own installer installs, whose tracked bin the owner replaced by a folder with an ignored file. */
const folderedBin = () => foldered(mergedWithEnv(commandSpec(commandKit())), 'bin', '--skip-worktree');

const CHANGED_BIN = `the kit's installer ${RUN} changed bin, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file; the branch creator/setup-kit was removed, and a second run stops the same way until the installer or the flag changes`;
const CHANGED_IGNORED = `the kit's installer ${RUN} changed bin/mine.private, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file${REMOVED}`;

const INTO_THE_FOLDER = [
  ['(d) a file beside the ones of the owner', {}, WROTE_OVER('bin')],
  ['a folder of its own there too', { KIT_INSTALL_EXTRA: { 'bin/own/deep/kit.md': 'kit\n' } }, WROTE_OVER('bin')],
  ['the ignored file of the owner', { KIT_INSTALL_EXTRA: { 'bin/mine.private': 'kit\n' } }, CHANGED_IGNORED],
  ['a plain file in place of the folder', { KIT_INSTALL_REMOVE: ['bin'], KIT_INSTALL_EXTRA: { bin: 'kit\n' } }, CHANGED_BIN],
];

for (const [name, extra, line] of INTO_THE_FOLDER) {
  test(`TC-flagged-kit-paths-05 a kit's own installer that writes into a folder the owner put in place of a flagged file stops the setup, and the undo leaves the folder, its files, the index and the flag as they were: ${name}`, async () => {
    const { repo, mine } = folderedBin();
    const before = [projectState(repo), ownersState(repo, [mine])];
    const fake = installing(extra);

    const run = await runSetup(repo, fake.env, GO);

    assertUndone(run, line, repo, before[0], fake);
    assert.deepEqual(ownersState(repo, [mine]), before[1]);
    assert.deepEqual(readdirSync(join(repo, 'bin')), ['mine.private']);
  });
}

const FAILING = { KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: broke' };
const commandProject = (files) => holding(mergedWithEnv(commandSpec(commandKit())), files);

test("TC-flagged-kit-paths-06 a file marked after the setup read the flags and before the kit's installer starts is on disk with its bytes when the installer fails", async () => {
  const { repo } = commandProject({ [NOTES]: '# Notes\n' });
  ownersHook(repo, 'post-checkout', `git update-index --assume-unchanged ${NOTES}`);
  const before = branchesOf(repo);

  const run = await runSetup(repo, installing(FAILING).env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.equal(lines(run.stderr).at(-1), `the kit's installer ${RUN} exited with 3: kit-install: broke${REMOVED}`, run.stderr);
  assert.deepEqual([headOf(repo), branchesOf(repo)], ['main', before]);
  assert.deepEqual(flaggedState(repo, [NOTES]).files[0][1], '# Notes\n');
  assert.equal(git(['ls-files', '-v', '--', NOTES], repo), `h ${NOTES}`);
});

const OVERRIDDEN = [
  ["a kit's own installer", () => commandProject({ [NOTES]: '# Notes\n' }), () => installing(FAILING), GO],
  ['a manifest kit', () => holding(mergedProject(forkSpec(failingCommitKit())), { [NOTES]: '# Notes\n' }), namedSetup, []],
];

for (const [name, prepared, faked, args] of OVERRIDDEN) {
  for (const mark of ['--assume-unchanged', '--skip-worktree']) {
    test(`bytes a hook of the owner writes and marks ${mark} while the setup makes its branch stay when the install fails: ${name}`, async () => {
      const { repo } = prepared();
      if (args.length === 0) useKitHooks(repo);
      const hooks = args.length === 0 ? '.githooks' : join('.git', 'hooks');
      mkdirSync(join(repo, hooks), { recursive: true });
      writeFileSync(join(repo, '.git', 'info', 'exclude'), '.githooks/post-checkout\n');
      writeFileSync(join(repo, hooks, 'post-checkout'), `#!/bin/sh\nprintf '# Mine\\n' > ${NOTES}\ngit update-index ${mark} ${NOTES}\n`, { mode: 0o755 });

      const run = await runSetup(repo, faked().env, args);

      assert.equal(run.status, 1, run.stdout);
      assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
      assert.equal(headOf(repo), 'main');
      assert.equal(textAt(repo, NOTES), '# Mine\n');
      assert.notEqual(git(['ls-files', '-v', '--', NOTES], repo), `H ${NOTES}`);
    });
  }
}

/** The project on a manifest kit that ships its task file, which takes the first tasks, with the text `ours` of that file on main and `files` beside it. */
const listedProject = (files = {}, ours = '- [ ] ours\n') => holding(mergedTeam(describedFork(forkKit((tree) => markKit(tree, '', { files: { 'tasks.md': '- [ ] one\n' } })), { tasks: listedTasks() })), { 'tasks.md': ours, ...files });

const AFTER_THE_KIT = 'git cat-file -e HEAD:autopilot-kit.lock.json 2>/dev/null || exit 0\n';

/** How `git ls-files -v` shows the tracked `path` once it is marked with `mark`. */
const marked = (path, mark) => `${mark === '--skip-worktree' ? 'S' : 'h'} ${path}`;

const FLAGGED_LATE = [
  ['(a) the configuration with the board number', CONFIG, 'post-checkout', '', () => mergedProject(forkSpec(forkKit()))],
  ['(b) the task file of the kit', 'tasks.md', 'post-checkout', '', listedProject],
  ['the configuration once its board number is committed', CONFIG, 'post-commit', '', () => mergedProject(forkSpec(forkKit()))],
  ['the task file once the kit is committed', 'tasks.md', 'post-commit', AFTER_THE_KIT, listedProject],
];

for (const [name, path, hook, when, prepared] of FLAGGED_LATE) {
  for (const mark of ['--assume-unchanged', '--skip-worktree']) {
    test(`TC-flagged-kit-paths-07 a file the setup writes itself that is marked ${mark} only after its last check stops the setup, which leaves it as main holds it: ${name}`, async () => {
      const { repo } = prepared();
      ownersHook(repo, hook, `${when}git update-index ${mark} ${path}`);
      const before = [branchesOf(repo), textAt(repo, path)];
      const fake = namedSetup();

      const run = await runSetup(repo, fake.env);

      assert.equal(run.status, 1, run.stdout);
      assert.equal(lines(run.stderr).at(-1), WROTE_OVER(path), run.stderr);
      assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('pr create')), []);
      assert.equal(headOf(repo), 'main');
      assert.deepEqual([branchesOf(repo), textAt(repo, path)], before);
      assert.equal(git(['ls-files', '-v', '--', path], repo), marked(path, mark));
      assert.equal(git(['status', '--porcelain'], repo), '');
    });
  }
}

const THEIRS = 'the words of the owner\n';
const WRITES_BOTH = ['tasks.md', NOTES].map((path) => `printf '${THEIRS.trimEnd()}\\n' > ${path}\n`).join('');

const AFTER_THE_COMMIT = [
  ['(a) bytes of the owner, assume-unchanged', '--assume-unchanged', WRITES_BOTH, '- [ ] one\n', [THEIRS, THEIRS]],
  ['(b) bytes of the owner, skip-worktree', '--skip-worktree', WRITES_BOTH, '- [ ] one\n', [THEIRS, THEIRS]],
  ['(c) the mark alone on the file the kit ships, assume-unchanged', '--assume-unchanged', '', '- [ ] ours\n', ['- [ ] ours\n', '# Notes\n']],
  ['(c) the mark alone on the file the kit ships, skip-worktree', '--skip-worktree', '', '- [ ] ours\n', ['- [ ] ours\n', '# Notes\n']],
];

for (const [name, mark, writes, ours, left] of AFTER_THE_COMMIT) {
  test(`TC-flagged-kit-paths-10 files marked once the kit is committed and before the first tasks go in hold after the undo what the owner wrote there, else what main holds: ${name}`, async () => {
    const { repo } = listedProject({ [NOTES]: '# Notes\n' }, ours);
    ownersHook(repo, 'post-commit', `${AFTER_THE_KIT}${writes}git update-index ${mark} tasks.md ${NOTES}`);
    const before = branchesOf(repo);

    const run = await runSetup(repo, namedSetup().env);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), WROTE_OVER('tasks.md'), run.stderr);
    assert.deepEqual([headOf(repo), branchesOf(repo)], ['main', before]);
    assert.deepEqual(['tasks.md', NOTES].map((path) => textAt(repo, path)), left);
    assert.deepEqual(git(['ls-files', '-v', '--', 'tasks.md', NOTES], repo).split('\n'), [marked(NOTES, mark), marked('tasks.md', mark)]);
  });
}

test("TC-flagged-kit-paths-11 (a) a copy the owner made of the configuration with its board number in a file they mark stays when the setup is undone", async () => {
  const { repo } = listedProject({ [NOTES]: '# Notes\n' });
  refuseFirstTasks(repo, 'tasks.md');
  ownersHook(repo, 'post-commit', `git cat-file -e HEAD:autopilot-kit.lock.json 2>/dev/null && exit 0\ncp ${CONFIG} ${NOTES}\ncp ${CONFIG} .git/copied\ngit update-index --assume-unchanged ${NOTES}`);

  const run = await runSetup(repo, namedSetup().env);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).endsWith(REMOVED), run.stderr);
  assert.equal(headOf(repo), 'main');
  assert.notEqual(textAt(repo, '.git/copied'), textAt(repo, CONFIG));
  assert.equal(textAt(repo, NOTES), textAt(repo, '.git/copied'));
  assert.equal(git(['ls-files', '-v', '--', NOTES], repo), `h ${NOTES}`);
});

test('TC-flagged-kit-paths-11 (b) the configuration marked once its board number is committed holds what main holds and keeps its mark after the undo, so a second run stops at it before any write', async () => {
  const { repo } = mergedProject(forkSpec(forkKit()));
  ownersHook(repo, 'post-commit', `git update-index --assume-unchanged ${CONFIG}`);
  const fake = namedSetup();
  const before = [branchesOf(repo), textAt(repo, CONFIG)];

  for (const line of [WROTE_OVER(CONFIG), LINE(CONFIG)]) {
    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 1, run.stdout);
    assert.equal(lines(run.stderr).at(-1), line, run.stderr);
    assert.deepEqual([branchesOf(repo), textAt(repo, CONFIG)], before);
    assert.equal(git(['ls-files', '-v', '--', CONFIG], repo), `h ${CONFIG}`);
  }
});

test('a flagged file an undo cannot put back is named once, and the others are back', () => {
  const repo = repoHolding(new Map([['loop.sh', '#!/bin/sh\n'], [NOTES, '# Notes\n']]));
  flagAll(repo, '--assume-unchanged');
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  flagged.bytes.set('loop.sh', 'link a\0b');
  writeFileSync(join(repo, NOTES), 'written by the setup\n');
  const undo = { fresh: [], flagged, flagsOn: (gitOk, listed) => clearedFlagsOn(repo, flagged, gitOk, listed), putBack: () => ['put back loop.sh'] };

  assert.deepEqual(undoSteps(repo, 'main', undo, {}, (args, input) => tryGit(args, repo, input).ok), { failed: ['put back loop.sh'], listed: [], branchRemoved: true });

  assert.equal(headOf(repo), 'main');
  assert.deepEqual([...tagsIn(repo)], [[NOTES, 'h'], ['loop.sh', 'h']]);
  assert.equal(textAt(repo, NOTES), '# Notes\n');
});

test('an undo leaves a file marked after the last reading of the flagged files on disk', () => {
  const repo = repoHolding(new Map([[NOTES, '# Notes\n']]));
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  flagAll(repo, '--assume-unchanged');
  const undo = { fresh: [], flagged, flagsOn: () => [], atRisk: () => [NOTES] };

  assert.deepEqual(undoSteps(repo, 'main', undo, {}, (args, input) => tryGit(args, repo, input).ok), { failed: [], listed: [], branchRemoved: true });

  assert.equal(textAt(repo, NOTES), '# Notes\n');
});
