import { git, removeTempFolders } from '../../support.mjs';
import { headOf } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { tryGit } from '../../../build/git.mjs';
import { freedToSwitch, holdFlagged } from '../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../setup/install/command/tracked/flags.mjs';
import { switchedBack } from '../../../setup/install/switch-back.mjs';
import { SETUP_BRANCH, undoSteps } from '../../../setup/kit-branch.mjs';
import { flagAll, repoHolding, tagsIn, textAt } from '../command-kit/instructions/support.mjs';

after(removeTempFolders);

const LOOP = 'loop.sh';
const NOTES = 'docs/notes.md';
const TEXT = '#!/bin/sh\n';
const NO_LINK = 'link a\0b';

/** A repository whose every file is assume-unchanged and whose owner deleted the loop, as held, and then on the setup branch, whose commit makes the loop running. */
function committedRepo() {
  const repo = repoHolding(new Map([[LOOP, TEXT], [NOTES, '# Notes\n']]));
  flagAll(repo, '--assume-unchanged');
  rmSync(join(repo, LOOP));
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  writeFileSync(join(repo, LOOP), TEXT);
  git(['update-index', '--chmod=+x', LOOP], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Run the loop'], repo);
  return { repo, flagged };
}

const assertOnMain = (repo) => {
  assert.equal(headOf(repo), 'main');
  assert.deepEqual([...tagsIn(repo)], [[NOTES, 'h'], [LOOP, 'h']]);
};

test('the switch back of a setup that went through puts back the flagged file it freed and leaves the other flagged files as they are', () => {
  const { repo, flagged } = committedRepo();
  writeFileSync(join(repo, NOTES), 'written by the setup\n');

  assert.deepEqual(switchedBack(repo, 'main', flagged), { failed: [], listed: [] });

  assertOnMain(repo);
  assert.equal(existsSync(join(repo, LOOP)), false);
  assert.equal(textAt(repo, NOTES), 'written by the setup\n');
});

test('a post-checkout hook that fails on arriving at main names the switch as failed, and the flagged file freed for it is put back', () => {
  const { repo, flagged } = committedRepo();
  writeFileSync(join(repo, '.git', 'hooks', 'post-checkout'), '#!/bin/sh\necho no >&2\nexit 1\n', { mode: 0o755 });

  assert.deepEqual(switchedBack(repo, 'main', flagged), { failed: ['switch back to main: no'], listed: [] });

  assertOnMain(repo);
  assert.equal(existsSync(join(repo, LOOP)), false);
});

test('a freed file the switch back of a setup that went through cannot put back is a failed step, and its flag is set again', () => {
  const { repo, flagged } = committedRepo();
  flagged.bytes.set(LOOP, NO_LINK);

  assert.deepEqual(switchedBack(repo, 'main', flagged), { failed: [`put back ${LOOP}`], listed: [] });

  assertOnMain(repo);
});

test('a flagged file an undo cannot put back is named once, and the others are back', () => {
  const { repo, flagged } = committedRepo();
  flagged.bytes.set(LOOP, NO_LINK);
  writeFileSync(join(repo, NOTES), 'written by the setup\n');
  const undo = { fresh: [], flagged, flagsOn: (gitOk, listed) => clearedFlagsOn(repo, flagged, gitOk, listed), putBack: () => [`put back ${LOOP}`] };

  assert.deepEqual(undoSteps(repo, 'main', undo, {}, (args, input) => tryGit(args, repo, input).ok), { failed: [`put back ${LOOP}`], listed: [], branchRemoved: true });

  assertOnMain(repo);
  assert.equal(textAt(repo, NOTES), '# Notes\n');
});

test('a freed file git cannot write from the index before the switch is a failed step of its own', () => {
  const { repo, flagged } = committedRepo();
  const gitOk = (args, input) => args[0] !== 'checkout-index' && tryGit(args, repo, input).ok;

  assert.deepEqual(freedToSwitch(repo, flagged, 'main', gitOk, []), { failed: [`write ${LOOP} from the index before the switch`], freed: [LOOP] });
});

test('a freed file whose folder became a link is not written through it', () => {
  const repo = repoHolding(new Map([[NOTES, '# Notes\n']]));
  flagAll(repo, '--assume-unchanged');
  const flagged = holdFlagged(repo);
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  git(['update-index', '--chmod=+x', NOTES], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Run the notes'], repo);
  mkdirSync(join(repo, 'elsewhere'));
  writeFileSync(join(repo, 'elsewhere', 'notes.md'), 'not of the project\n');
  rmSync(join(repo, 'docs'), { recursive: true });
  symlinkSync(join(repo, 'elsewhere'), join(repo, 'docs'), 'junction');

  assert.deepEqual(freedToSwitch(repo, flagged, 'main', (args, input) => tryGit(args, repo, input).ok, []), { failed: [], freed: [NOTES] });

  assert.equal(textAt(repo, 'elsewhere/notes.md'), 'not of the project\n');
});
