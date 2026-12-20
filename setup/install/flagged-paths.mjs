// The stop before any write at a path the setup is about to write that the clone marks for git to take as unchanged, skip-worktree or assume-unchanged, and the one once its branch is made at such a path marked since or written by the install all the same.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCK_FILE, TEAM_RECORD, onDisk } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes } from '../../build/git.mjs';
import { byCodePoint } from '../kit-check/profile/project/places.mjs';
import { SetupError, listedAbove, namedPaths } from '../state.mjs';
import { flaggedPaths } from './command/tracked/flagged.mjs';
import { stateLinePaths } from './manifest/state-line.mjs';
import { stepsIn } from './reach.mjs';

/** The stop at a write over a flagged file on the setup branch, which a second run meets before any write. */
class FlaggedFilesWritten extends SetupError {
  secondRun = 'stops until the flag is cleared';
}

const MARKED = 'which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged)';

function diskBytes(root, path) {
  try {
    return readFileSync(join(root, path));
  } catch {
    return undefined;
  }
}

/** Whether the creator's record with the text `bytes` lists `path`, one that is no JSON taken to list it. */
function lists(bytes, path) {
  try {
    return typeof JSON.parse(bytes)?.files?.[path] === 'string';
  } catch {
    return true;
  }
}

/** The files the board number goes into: `boardFile` and the creator's record when it lists that file, on disk or on main. */
function boardFiles(root, boardFile) {
  if (boardFile === null) return [];
  const committed = headBytes(root, TEAM_RECORD);
  return lists(diskBytes(root, TEAM_RECORD), boardFile) || (committed !== null && lists(committed, boardFile)) ? [boardFile, TEAM_RECORD] : [boardFile];
}

/** The paths an install of a kit by its manifest writes in `root`, of what it ships and the state line. */
function manifestPaths(root, { kit, seeds }) {
  return [...kit, ...seeds.filter((path) => onDisk(root, path).kind === 'absent'), ...stateLinePaths(root)];
}

/** The paths of the project at `root` the setup writes itself for the kit of a target: the files it copies (`files`) or its manifest `ships`, the seeds only where the disk has none and the line of `.gitignore` its installer adds, the lock, and of its own steps `boardFile`, which keeps the board number, and `taskFile`, which gets the first tasks, each null for none. */
export function writtenPaths(root, { files, ships }, { boardFile, taskFile }) {
  const kit = files?.keys() ?? (ships === undefined ? [] : manifestPaths(root, ships));
  return [...boardFiles(root, boardFile), ...kit, LOCK_FILE, ...(taskFile === null ? [] : [taskFile])];
}

/** The paths among `flagged`, as git names them, that a write in `root` reaches, whatever stands on disk, in code-point order: those at the place of a path of `written`, which a write follows a link to, or of `made`, what an install left there, a link its own; those where such a path has a folder on the way; and those with a folder on the way where such a path is a file. */
export function flaggedAmong(root, flagged, written, made = []) {
  if (flagged.length === 0) return [];
  const stepsOf = stepsIn(root);
  const files = new Set();
  const folders = new Set();
  const write = (path, follows) => {
    const steps = stepsOf(path);
    const file = steps.pop();
    files.add(file.at);
    if (follows && !file.folder) files.add(file.leads);
    for (const { at, leads } of steps) folders.add(at).add(leads);
  };
  for (const path of written) write(path, true);
  for (const path of made) write(path, false);
  const reached = (path) => {
    const steps = stepsOf(path);
    const { at } = steps.pop();
    return files.has(at) || folders.has(at) || steps.some((step) => files.has(step.at) || (step.folder && files.has(step.leads)));
  };
  return flagged.filter(reached).sort(byCodePoint);
}

/** Stops before any write at the flagged files of the project at `root` that a write to `written` reaches; `nothing` is what the line says was not written. */
export function refuseFlagged(root, written, nothing = 'nothing was written') {
  const paths = flaggedAmong(root, flaggedPaths(root), written);
  if (paths.length > 0) throw new SetupError(`the setup writes ${namedPaths(paths)}, ${MARKED}, and ${nothing}; the owner sets bytes of their own there aside, clears the flag with git update-index --no-skip-worktree <path> or git update-index --no-assume-unchanged <path>, and runs the setup again`, listedAbove(paths));
}

/** Stops, once the setup branch is made, at the flagged files of the project at `root` that a write to `written` reaches, before it or after, or the install of the kit at `made`. */
export function refuseFlaggedWritten(root, written, made) {
  const paths = flaggedAmong(root, flaggedPaths(root), written, made);
  if (paths.length > 0) throw new FlaggedFilesWritten(`the setup or the install of the kit writes over ${namedPaths(paths)}, ${MARKED}, and the setup takes no such file`, listedAbove(paths));
}
