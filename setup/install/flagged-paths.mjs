// The stop before any write at a path the setup is about to write that the clone marks for git to take as unchanged, skip-worktree or assume-unchanged, and the one right after an install that wrote over such a file all the same.

import { lstatSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { LOCK_FILE, TEAM_RECORD, onDisk } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes } from '../../build/git.mjs';
import { byCodePoint, folded } from '../kit-check/profile/project/places.mjs';
import { SetupError, listedAbove, namedPaths } from '../state.mjs';
import { flaggedPaths } from './command/tracked/flagged.mjs';

/** The stop at an install that wrote over a flagged file, which a second run meets before any write. */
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

/** The paths of the project at `root` the setup writes itself for the kit of a target: the files it copies (`files`) or its manifest `ships`, the seeds only where the disk has none, the lock, and of its own steps `boardFile`, which keeps the board number, and `taskFile`, which gets the first tasks, each null for none. */
export function writtenPaths(root, { files, ships = { kit: [], seeds: [] } }, { boardFile, taskFile }) {
  const seeds = ships.seeds.filter((path) => onDisk(root, path).kind === 'absent');
  return [...boardFiles(root, boardFile), ...(files === undefined ? ships.kit : files.keys()), ...seeds, LOCK_FILE, ...(taskFile === null ? [] : [taskFile])];
}

/** The identity of the file at `path` of `root` as `stat` finds it, undefined for none. */
function fileAt(stat, root, path) {
  try {
    const { dev, ino } = stat(join(root, path), { bigint: true });
    return `${dev} ${ino}`;
  } catch {
    return undefined;
  }
}

/** Whether the file system of `root` finds git's own entry by its name in capitals. */
function ignoresCase(root) {
  const found = fileAt(lstatSync, root, '.git');
  return found !== undefined && found === fileAt(lstatSync, root, '.GIT');
}

const foldersOn = (path) => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** The paths among `flagged`, as git names them, that a write to the paths `written` of `root` reaches, in code-point order: the same name, or the same file on disk by another name or through a link; and of those absent from the disk the same name as the file system takes it, or a file that stands where the other needs a folder, whose entry git drops. */
export function flaggedAmong(root, flagged, written) {
  if (flagged.length === 0) return [];
  const exact = new Set(written);
  const files = new Set(written.flatMap((path) => [fileAt(lstatSync, root, path), fileAt(statSync, root, path)]).filter(Boolean));
  const nameOf = ignoresCase(root) ? folded : (path) => path;
  const names = new Set(written.map(nameOf));
  const folders = new Set([...names].flatMap(foldersOn));
  const collides = (name) => names.has(name) || folders.has(name) || foldersOn(name).some((folder) => names.has(folder));
  const reached = (path) => {
    if (exact.has(path)) return true;
    const file = fileAt(lstatSync, root, path);
    return file === undefined ? collides(nameOf(path)) : files.has(file);
  };
  return flagged.filter(reached).sort(byCodePoint);
}

/** Stops before any write at the flagged files of the project at `root` that a write to `written` reaches; `nothing` is what the line says was not written. */
export function refuseFlagged(root, written, nothing = 'nothing was written') {
  const paths = flaggedAmong(root, flaggedPaths(root), written);
  if (paths.length > 0) throw new SetupError(`the setup writes ${namedPaths(paths)}, ${MARKED}, and ${nothing}; the owner sets bytes of their own there aside, clears the flag with git update-index --no-skip-worktree <path> or git update-index --no-assume-unchanged <path>, and runs the setup again`, listedAbove(paths));
}

/** Stops, before anything of the kit is staged, at the flagged files of the project at `root` that the install of the kit wrote at `written`. */
export function refuseFlaggedWritten(root, written) {
  const paths = flaggedAmong(root, flaggedPaths(root), written);
  if (paths.length > 0) throw new FlaggedFilesWritten(`the install of the kit wrote over ${namedPaths(paths)}, ${MARKED}, and the setup takes no such file`, listedAbove(paths));
}
