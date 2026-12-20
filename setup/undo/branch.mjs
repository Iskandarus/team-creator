// The undo of a setup stopped on its branch, run with every hook off, and the line of the stop with what the undo left.

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tryGit } from '../../build/git.mjs';
import { MovedKit } from '../install/manifest/installer.mjs';
import { SetupError, detailLines, listedAbove, namedPaths } from '../state.mjs';
import { dropFolder } from './files.mjs';
import { SETUP_BRANCH, undoSteps } from './steps.mjs';

/** Runs `work` with the git options that turn every hook off: an empty folder as core.hooksPath. */
export function withHooksOff(work) {
  const noHooks = mkdtempSync(join(tmpdir(), 'creator-no-hooks-'));
  try {
    return work(['-c', `core.hooksPath=${noHooks}`]);
  } finally {
    dropFolder(noHooks);
  }
}

/** What a second run does after the undo of an install stopped by `error`, the setup branch removed. */
const secondRun = (error) => error?.secondRun ?? (error instanceof MovedKit ? 'checks the kit again' : 'installs the kit again');

const CHANGED_LEFT = 'stops at the files git sees changed until the owner commits or restores them';

/** The line of the stop of `error` with what the undo, or the switch back of a kit committed whole, left: whether the branch went, each step that failed, the copy of the owner's files it `kept`, as `{folder, paths}`, the paths it kept in doubt, and whether git sees the project changed after a compare that failed (`changedLeft`). */
export function stopAfterUndo(error, branchRemoved, failed, doubtful, kept = null, changedLeft = false) {
  const notes = [branchRemoved ? `the branch ${SETUP_BRANCH} was removed, and a second run ${changedLeft ? CHANGED_LEFT : secondRun(error)}` : `the branch ${SETUP_BRANCH} is kept, and a second run stops at it until the owner deletes it`];
  notes.push(...failed.map((step) => `the setup could not ${step}`));
  if (kept !== null) notes.push(`the setup kept the copy of ${namedPaths(kept.paths)} in ${kept.folder}, and the owner puts it back from there before a second run`);
  if (doubtful.length > 0) notes.push(`the setup kept ${namedPaths(doubtful)}, which may have been on disk before it ran, and the owner removes those of them the kit wrote before a second run`);
  return [error instanceof SetupError ? error.message : `The setup stopped: ${detailLines(error.message)}`, ...notes].join('; ');
}

/** What undoSteps answers for the setup of the project at `root`, with git's own words on a call that failed, an undo that breaks off as a failed step of its own. */
function undoTried(root, base, undo, before) {
  let words = '';
  const gitOk = (off) => (args, input) => {
    const result = tryGit([...off, ...args], root, input);
    words = result.stderr;
    return result.ok;
  };
  try {
    return withHooksOff((off) => undoSteps(root, base, undo, before, gitOk(off), () => words));
  } catch (error) {
    const exists = tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`], root).ok;
    return { failed: [`go through the undo to its end: ${detailLines(error.message)}`], listed: [], branchRemoved: !exists };
  }
}

/** Undoes the setup of the project at `root` that `error` stopped, as undoSteps does; answers the stop: the lines on what the undo found, the paths its last line names in short, and that line. */
export function undone(root, base, undo, before, error) {
  const { failed, listed, branchRemoved, changedLeft = false } = undoTried(root, base, undo, before);
  const { lines, kept } = undo.copies.settle();
  const paths = [...(error instanceof SetupError ? error.listed : []), ...listed, ...listedAbove(undo.doubtful), ...listedAbove(kept?.paths ?? [])];
  return new SetupError(stopAfterUndo(error, branchRemoved, failed, undo.doubtful, kept, changedLeft), [...lines, ...new Set(paths)]);
}
