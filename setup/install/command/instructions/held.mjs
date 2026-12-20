// The files of a project a kit's own installer may not change, held before it runs: the team's, which change only through the creator's edit, and the personal files of Claude Code, which no kit writes; the stops at a change to them, and the undo that writes them back from the bytes held.

import { chmodSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Refusal } from '../../../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { pathProblem } from '../../../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { TEAM_RECORD, teamRecordPaths } from '../../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { SetupError } from '../../../state.mjs';
import { linkTo } from '../../../undo/files.mjs';
import { byCodePoint, folded, localPlace, teamPlace } from '../../../kit-check/profile/project/places.mjs';
import { stepsIn } from '../../reach.mjs';

/** The stop at an installer that changed the team's own files, which a second run with it meets again. */
class TeamFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the team changes';
}

/** The stop at an installer that wrote the personal files of Claude Code, which a second run with it meets again. */
class LocalFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer changes';
}

const guarded = (path) => teamPlace(path) || localPlace(path);

/** The paths of the creator's record on disk with the record itself, refused as a SetupError when the record cannot be read or names a path outside the project. */
export function recordPaths(root) {
  let paths;
  try {
    paths = teamRecordPaths(root);
  } catch (error) {
    if (error instanceof Refusal) throw new SetupError(`${error.message}; the owner fixes it on main, and runs the setup again.`);
    throw error;
  }
  const unsafe = paths.find((path) => pathProblem(path) !== null);
  if (unsafe !== undefined) throw new SetupError(`${TEAM_RECORD} names ${unsafe}, which ${pathProblem(unsafe)}; the owner fixes it on main, and runs the setup again.`);
  return paths;
}

/** What lies at `path` in `root`: the bytes of a file, the target of a link, 'folder', or null for nothing. */
export function contentAt(root, path) {
  const file = join(root, path);
  let stat;
  try {
    stat = lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
  if (stat.isSymbolicLink()) return `link ${readlinkSync(file)}`;
  return stat.isFile() ? readFileSync(file) : 'folder';
}

export const sameContent = (a, b) => a === b || (Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.equals(b));

/** What lies before the installer runs at the files of `root` it may not change: `record`, the paths of the creator's record with the record itself, and `bytes`, each of those and of `files` on disk in the team's or the local places with what lies there. */
export function holdFiles(root, files) {
  const record = new Set(recordPaths(root));
  const paths = [...new Set([...record, ...[...files.keys()].filter(guarded)])];
  return { record, bytes: new Map(paths.map((path) => [path, contentAt(root, path)])) };
}

/** The paths `held` holds with those of `files` on disk in the team's or the local places. */
export const heldPaths = (held, files) => [...new Set([...held.bytes.keys(), ...[...files.keys()].filter(guarded)])];

/** Whether a folder `path` lies in under `root` is a link, up to the first that is no folder on disk. */
export function linkedParent(root, path) {
  const parts = path.split('/');
  for (let count = 1; count < parts.length; count += 1) {
    const stat = lstatSync(join(root, ...parts.slice(0, count)), { throwIfNoEntry: false });
    if (stat === undefined) return false;
    if (stat.isSymbolicLink()) return true;
    if (!stat.isDirectory()) return false;
  }
  return false;
}

/** The permission bits of the file at `path` in `root`, undefined for anything else there. */
export function modeAt(root, path) {
  const stat = lstatSync(join(root, path), { throwIfNoEntry: false });
  return stat?.isFile() ? stat.mode & 0o777 : undefined;
}

/** Puts `before`, as contentAt answers it, at `file` in place of `now`. */
function rewrite(file, before, now) {
  rmSync(file, { recursive: now === 'folder', force: true });
  if (before === null) return;
  mkdirSync(dirname(file), { recursive: true });
  if (Buffer.isBuffer(before)) writeFileSync(file, before);
  else linkTo(before.slice('link '.length), file);
}

/** Answers whether a path of `root` stands at the same place on disk as another of `paths`, a name the file system takes for the same, such as one that differs only in case. */
function samePlaceAs(root, paths) {
  return (path) => {
    const named = paths.filter((other) => other !== path && folded(other) === folded(path));
    if (named.length === 0) return false;
    const stepsOf = stepsIn(root);
    const placeOf = (one) => stepsOf(one).at(-1).at;
    return named.some((other) => placeOf(other) === placeOf(path));
  };
}

/** Puts each of `paths` in `root` back as `held` holds it, by its bytes rather than by what git sees, with its permission bits where `held.modes` has them, and removes a file or link at those it did not hold, never a folder there, a path under a linked folder nor one that stands where a held one or one of `kept` does, each only once `copies` holds on disk what it puts back and what it finds; answers those it could not put back. */
export function heldBack(root, held, paths, copies, kept = []) {
  const failed = [];
  const elsewhere = samePlaceAs(root, [...[...held.bytes].filter(([, content]) => content !== null).map(([path]) => path), ...kept]);
  for (const path of paths) {
    const before = held.bytes.get(path) ?? null;
    if (before === 'folder' || (before === null && elsewhere(path))) continue;
    const file = join(root, path);
    try {
      if (linkedParent(root, path)) throw new Error(`a folder of ${path} is a link`);
      const now = contentAt(root, path);
      if (before === null && now === 'folder') continue;
      const mode = held.modes?.get(path);
      if (!sameContent(before, now)) {
        if (!copies.secure(path, before, mode)) throw new Error(`no copy of ${path} could be kept`);
        rewrite(file, before, now);
      }
      if (mode !== undefined && modeAt(root, path) !== mode) chmodSync(file, mode);
    } catch {
      failed.push(`put back ${path}`);
    }
  }
  return failed;
}

/** `paths` without one that lies under another of them, joined. */
const named = (paths) => paths.filter((path) => !paths.some((other) => path.startsWith(`${other}/`))).join(', ');

/** Stops at the held `paths` the installer changed, removed or created against `held`: at the team's first, the record's paths and those in the team's places, else at the personal files of Claude Code; the same bytes are no change, so the paths `found` changed answer without the held ones. */
export function mustLeaveHeld(root, run, held, paths, found) {
  const changed = paths.filter((path) => !sameContent(held.bytes.get(path) ?? null, contentAt(root, path))).sort(byCodePoint);
  const team = changed.filter((path) => held.record.has(path) || teamPlace(path));
  if (team.length > 0) throw new TeamFilesChanged(`the kit's installer ${run} changed ${named(team)}, files of the team, which change only through the creator's edit`);
  if (changed.length > 0) throw new LocalFilesChanged(`the kit's installer ${run} changed ${named(changed)}, personal files of Claude Code that no kit writes, which the setup does not take`);
  return { ...found, changed: found.changed.filter((path) => !held.bytes.has(path)) };
}
