// The machine's queue command, which every session of the computer runs from its resources folder and the pinned installer places: the owner's kit places it, and an install of any other kit is kept off that folder and leaves the step to the owner.

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOwnersKit } from '../../kit-check/named.mjs';

const FOLDER = 'AUTOPILOT_RESOURCES_DIR';
const PLACE = 'scripts/autopilot/resources/machine/place.mjs';
const PLACED = 'machine command ';

/** Whether the kit of a target brings the command that places it: among the files its manifest `ships`, or in the tree its own installer comes from, whose paths `modes()` gives. */
const bringsCommand = ({ way, ships, modes }) => (way === 'command' ? [...modes().keys()].some((path) => `/${path}`.endsWith(`/${PLACE}`)) : Boolean(ships?.kit.includes(PLACE)));

/** The line of the step the owner takes for the kit of `target`, when it is not the owner's and brings the command that places it, and of what else places it later; none for any other kit. */
export const machineLines = (target) => (isOwnersKit(target.source) || !bringsCommand(target) ? [] : [`The setup does not place this kit's queue command on the computer, where every session of every project shares the one in ~/.claude/resources: once the kit is merged, the owner who wants it there runs "node ${PLACE}" in the project. An install or an update by the kit's own command places it too, unless AUTOPILOT_RESOURCES_DIR names another folder for that command.`]);

/** Whether `line` of an installer is the one on the command it placed or kept. */
export const isPlaced = (line) => line.startsWith(PLACED);

/** `say` for the lines of an installer of the kit at `source`: of a kit other than the owner's without the one on the command, which names a folder of `offMachine`. */
export const sayingOf = (source, say) => (line) => {
  if (isOwnersKit(source) || !isPlaced(line)) say(line);
};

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
