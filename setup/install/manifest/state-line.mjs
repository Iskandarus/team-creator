// The line of the project's .gitignore that keeps the kit's run state out of git, which the pinned installer adds where the project has none.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onDisk } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { ignoreStateFolder } from '../../../.kit/kit/scripts/autopilot/kit/seed/state-folder.mjs';
import { ignoredNames, trackedFiles } from '../../../build/git.mjs';
import { contentAt, sameContent } from '../command/instructions/held.mjs';

/** The files of `root` the pinned installer writes for that line, as it plans them, each as `{path, bytes}`: `.gitignore`, or none when the project ignores the state folder. */
export function stateLineWrites(root) {
  const plan = { writes: [], notes: [] };
  ignoreStateFolder(root, plan, []);
  return plan.writes;
}

/** The paths of those files. */
export const stateLinePaths = (root) => stateLineWrites(root).map(({ path }) => path);

/** Of `paths`, those of the state line, the ones the kit commit holds: a `.gitignore` the project itself ignores stays on the owner's disk alone. */
export function committedOf(root, paths) {
  const ignored = ignoredNames(root, paths);
  return paths.filter((path) => !ignored.includes(path));
}

/** Holds what lies at the paths of `writes`, as stateLineWrites answers them, of `root` now; answers the call that puts each file back byte for byte once the undo `switched` back, or else only one git does not track, since the setup branch may hold its own, bytes that are not those of `writes` kept in `copies` first, and names the steps that failed. */
export function holdStateLine(root, writes, copies) {
  const held = writes.map(({ path, bytes }) => [path, onDisk(root, path), bytes]).filter(([, { kind }]) => kind === 'file');
  return (switched) => held.flatMap(([path, { bytes }, written]) => {
    try {
      if (!switched && trackedFiles(root).includes(path)) return [];
      const now = contentAt(root, path);
      if (sameContent(now, bytes)) return [];
      if (!sameContent(now, written) && !copies.secure(path, bytes)) return [`put back ${path}`];
      writeFileSync(join(root, path), bytes);
      return [];
    } catch {
      return [`put back ${path}`];
    }
  });
}
