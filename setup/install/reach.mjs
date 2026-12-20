// Where the paths of a project lie on disk, each step of a path by the identity of what stands there or, where nothing does, by its name in its folder, so that two names of one place compare equal.

import { lstatSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { folded } from '../kit-check/profile/project/places.mjs';

/** What `stat` finds at `file`, whether it is a folder and its identity `id`, undefined where the file system keeps none; undefined for nothing there. */
function found(stat, file) {
  try {
    const entry = stat(file, { bigint: true });
    return { folder: entry.isDirectory(), id: entry.ino === 0n ? undefined : `${entry.dev} ${entry.ino}` };
  } catch {
    return undefined;
  }
}

/** Whether the file system of `root` finds git's own entry by its name in capitals. */
function ignoresCase(root) {
  const [named, capitals] = ['.git', '.GIT'].map((name) => found(lstatSync, join(root, name)));
  return capitals !== undefined && named?.id === capitals.id;
}

/** Answers, for a path of the project at `root`, its steps, the folders on the way and the path itself last: `at`, the place the step names, `leads`, the place a link there leads to and else `at`, and whether a `folder` stands there, through a link too. */
export function stepsIn(root) {
  const nameOf = ignoresCase(root) ? folded : (name) => name;
  const top = { leads: found(statSync, root)?.id ?? '', folder: true };
  const known = new Map();
  const lookedUp = (path, parent) => {
    const named = `${parent.leads}/${nameOf(path.slice(path.lastIndexOf('/') + 1))}`;
    const own = parent.folder ? found(lstatSync, join(root, path)) : undefined;
    if (own === undefined) return { at: named, leads: named, folder: false };
    const led = found(statSync, join(root, path));
    const at = own.id ?? named;
    return { at, leads: led === undefined ? at : led.id ?? named, folder: led?.folder ?? false };
  };
  return (path) => {
    let parent = top;
    return path.split('/').map((_, index, parts) => {
      const step = parts.slice(0, index + 1).join('/');
      if (!known.has(step)) known.set(step, lookedUp(step, parent));
      parent = known.get(step);
      return parent;
    });
  };
}
