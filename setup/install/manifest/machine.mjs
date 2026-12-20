// The machine's queue command, which every session of the computer runs from its resources folder and the pinned installer places: the owner's kit places it, and an install of any other kit is kept off that folder and leaves the step to the owner.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOwnersKit } from '../../kit-check/named.mjs';

const FOLDER = 'AUTOPILOT_RESOURCES_DIR';
const PLACE = 'scripts/autopilot/resources/machine/place.mjs';
const PLACED = 'machine command ';

/** The line of the step the owner takes for a kit other than the owner's whose manifest `ships` the command that places it, none for any other kit. */
export const machineLines = ({ source, ships }) => (isOwnersKit(source) || !ships?.kit.includes(PLACE) ? [] : [`The setup does not place this kit's queue command on the computer, where every session of every project shares the one in ~/.claude/resources: once the kit is merged, the owner who wants it there runs "node ${PLACE}" in the project.`]);

/** The lines `out` of the installer without the one on a command it placed in a folder of `offMachine`. */
export const withoutPlaced = (out) => out.filter((line) => !line.startsWith(PLACED));

/** Runs the install `work` of the kit at `source`, with the resources folder of the machine, for a kit other than the owner's, taken for a temp folder that goes with the run. */
export async function offMachine(source, work) {
  if (isOwnersKit(source)) return work();
  const held = process.env[FOLDER];
  const folder = mkdtempSync(join(tmpdir(), 'creator-resources-'));
  process.env[FOLDER] = folder;
  try {
    return await work();
  } finally {
    if (held === undefined) delete process.env[FOLDER];
    else process.env[FOLDER] = held;
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}
