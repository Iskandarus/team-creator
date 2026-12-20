import { git, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../../build/git.mjs';
import { heldSince, holdFlagged } from '../../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../../setup/install/command/tracked/flags.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../../setup/kit-branch.mjs';
import { repoHolding, tagsIn, textAt } from '../../command-kit/instructions/support.mjs';
import { CONFIG, NOTES, branchesOf, headOf } from '../support.mjs';

after(removeTempFolders);

const DOCS = ['docs/a.md', 'docs/b.md', 'docs/c.md', 'docs/d.md'];

const CASES = [
  ['one skip-worktree file', [NOTES], `set the skip-worktree flag of ${NOTES}`, []],
  ['(b) four skip-worktree files', DOCS, 'set the skip-worktree flag of 4 files (docs/a.md, docs/b.md, docs/c.md and 1 more)', DOCS],
];

/** A repository on a setup branch that differs from main in the configuration, marked assume-unchanged there, and in `paths`, whose skip-worktree mark from before was cleared; answers it with its flagged files as the setup holds them. */
function clearedRepo(paths) {
  const files = [CONFIG, ...paths];
  const repo = repoHolding(new Map(files.map((path) => [path, 'main\n'])));
  git(['update-index', '--skip-worktree', '--', ...paths], repo);
  const held = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  git(['update-index', '--no-skip-worktree', '--', ...paths], repo);
  for (const path of files) writeFileSync(join(repo, path), 'setup\n');
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-a', '-m', 'Write the files'], repo);
  git(['update-index', '--assume-unchanged', '--', CONFIG], repo);
  return { repo, flagged: heldSince(repo, held, new Map(files.map((path) => [path, Buffer.from('setup\n')]))) };
}

for (const [name, paths, step, above] of CASES) {
  test(`TC-flagged-bytes-copy-06 an undo that cannot set the marks of one kind sets those of the other and names once what it could not set: ${name}`, () => {
    const { repo, flagged } = clearedRepo(paths);
    const main = git(['rev-parse', 'main'], repo);
    const gitOk = (args, input) => !args.includes('--skip-worktree') && tryGit(args, repo, input).ok;

    const { failed, listed, branchRemoved } = undoSteps(repo, 'main', { fresh: [], flagged, flagsOn: (ok, into) => clearedFlagsOn(repo, flagged, ok, into) }, {}, gitOk);

    assert.deepEqual([failed, listed, branchRemoved], [[step], above, true]);
    assert.equal(tagsIn(repo).get(CONFIG), 'h');
    assert.deepEqual([headOf(repo), branchesOf(repo)], ['main', `main ${main}`]);
    assert.deepEqual([CONFIG, ...paths].map((path) => textAt(repo, path)), [CONFIG, ...paths].map(() => 'main\n'));
  });
}
