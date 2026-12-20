// The line of the project's .gitignore that keeps the kit's run state out of git, which the pinned installer adds where the project has none.

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onDisk } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { ignoreStateFolder } from '../../../.kit/kit/scripts/autopilot/kit/seed/state-folder.mjs';
import { ignoredNames } from '../../../build/git.mjs';

/** The paths of `root` the pinned installer writes for that line, as it plans them: `.gitignore`, or none when the project ignores the state folder. */
export function stateLinePaths(root) {
  const plan = { writes: [], notes: [] };
  ignoreStateFolder(root, plan, []);
  return plan.writes.map(({ path }) => path);
}

/** Of `paths`, those of the state line, the ones the kit commit holds: a `.gitignore` the project itself ignores stays on the owner's disk alone. */
export function committedOf(root, paths) {
  const ignored = ignoredNames(root, paths);
  return paths.filter((path) => !ignored.includes(path));
}

/** Holds what lies at `paths` of `root` now; answers the call that puts each file back byte for byte and names the steps that failed. */
export function holdStateLine(root, paths) {
  const held = paths.map((path) => [path, onDisk(root, path)]).filter(([, { kind }]) => kind === 'file');
  return () => held.flatMap(([path, { bytes }]) => {
    try {
      if (!readFileSync(join(root, path)).equals(bytes)) writeFileSync(join(root, path), bytes);
      return [];
    } catch {
      return [`put back ${path}`];
    }
  });
}
