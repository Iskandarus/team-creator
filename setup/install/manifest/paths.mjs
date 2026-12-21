// The paths of a project around the pinned installer: what git lists on disk before it runs, which of them it surely wrote, and the removal of one with the folders it leaves empty.

import { readFileSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { LOCK_FILE } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { git, ignoredNames } from '../../../build/git.mjs';
import { isDevice } from '../../kit-check/profile/project/places.mjs';
import { kindAt } from '../../undo/files.mjs';
import { linksAmong } from '../../undo/git/links.mjs';
import { ignoredStop } from '../texts.mjs';

/** `path` folded past what any file system folds, so that a file system that ignores case or normalizes Unicode never tells apart two names whose folds differ. */
const fold = (path) => path.normalize('NFC').toUpperCase().toLowerCase().normalize('NFC');

/** Whether `path` names one file on every file system: plain ASCII, with no segment Windows takes for another name (a trailing dot or space, a short name with `~`, a stream after `:`, a backslash, a device; see isDevice). */
const plainPath = (path) => /^[ -~]*$/.test(path) && path.split('/').every((segment) => !/[. ]$|[~:\\]/.test(segment) && !isDevice(segment));

const parentsOf = (path) => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** The paths on disk in the project as git lists them, tracked or not (a folder it tracks nothing in as `folder/`, a gitlink as `folder`): `exact` as listed, `folded` case-folded without the trailing slash, `present`, those and every folder they lie in, case-folded, and `links`, the links on the way to them, by target. */
export function pathsOnDisk(root) {
  const exact = new Set(git(['ls-files', '-z', '--cached', '--others', '--directory'], root).split('\0').filter(Boolean));
  const folded = new Set([...exact].map((path) => fold(path.replace(/\/$/, ''))));
  return { exact, folded, present: new Set([...folded, ...[...folded].flatMap(parentsOf)]), links: linksAmong(root, [...exact]) };
}

/** The paths the installer's lines `out` name after `label`. */
export const listedAs = (out, label) => out.filter((line) => line.startsWith(`${label} `)).map((line) => line.slice(label.length + 1));

/** Whether `path` lies under a path git listed `before` as a whole: a folder it tracks nothing in, or a gitlink. */
const underListedPath = (before, path) => parentsOf(fold(path)).some((parent) => before.folded.has(parent));

/** The paths the pinned installer may have written, out of the lock, the seeds it lists, the kit files of the lock and the `stateLine` paths: `fresh`, surely not on disk `before` it ran, and `doubtful`, kept since git listed them, or a path they lie under, differently, or since their name is not plain (see plainPath), which file systems take in ways of their own. */
export function installedPaths(root, out, before, stateLine) {
  if (out[0]?.startsWith('already at ')) return { fresh: [], doubtful: [] };
  const files = Object.keys(JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).files);
  const everyKitFileWritten = Number(out[0]?.match(/^installed \S+: (\d+) kit files written/)?.[1]) === files.length;
  const candidates = [...new Set([LOCK_FILE, ...listedAs(out, 'seeded'), ...files, ...stateLine])].filter((path) => !before.exact.has(path));
  const doubt = (path) => !plainPath(path) || before.folded.has(fold(path)) || (!everyKitFileWritten && underListedPath(before, path));
  return { fresh: candidates.filter((path) => !doubt(path)), doubtful: candidates.filter(doubt) };
}

/** Refuses kit paths the project's ignore rules ignore: before the installer, which refuses them in words of its own, and before git add, which refuses them too. */
export function mustNotBeIgnored(root, paths) {
  const ignored = ignoredNames(root, paths);
  if (ignored.length > 0) throw ignoredStop(ignored);
}

/** Removes the file or link at `path` and then each parent folder it leaves empty, up to `root` or a folder that was on disk `before`; a folder at `path` and a parent that cannot be read or removed stay. */
function removeWithEmptyParents(root, path, before) {
  const kind = kindAt(join(root, path));
  if (kind === 'folder') return;
  if (kind !== undefined) rmSync(join(root, path), { force: true });
  try {
    for (let folder = dirname(path); folder !== '.' && plainPath(folder) && !before.present.has(fold(folder)); folder = dirname(folder)) {
      if (readdirSync(join(root, folder)).length > 0) return;
      rmdirSync(join(root, folder));
    }
  } catch {}
}

/** Whether removeWithEmptyParents took `path` away without an error. */
export function removed(root, path, before) {
  try {
    removeWithEmptyParents(root, path, before);
    return true;
  } catch {
    return false;
  }
}
