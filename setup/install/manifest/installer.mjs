// The install of a kit by its manifest: the pinned installer run on the kit at its tag, the check that the lock names the checked commit, and the paths the kit commit holds.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runKit } from '../../../.kit/kit/scripts/autopilot/kit/kit.mjs';
import { LOCK_FILE } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { isOwnersKit } from '../../kit-check/named.mjs';
import { fromSnapshot, movedKit } from '../../kit-tag.mjs';
import { SetupError } from '../../state.mjs';
import { isPlaced, sayingOf } from './machine.mjs';
import { installedPaths, listedAs, mustNotBeIgnored } from './paths.mjs';
import { committedOf, holdStateLine, stateLinePaths } from './state-line.mjs';

/** A stop at an installed lock whose commit is not the checked one. */
export class MovedKit extends SetupError {}

/** Refuses an installed lock whose commit is not the one the setup checked, before anything of the kit is staged or committed. */
function mustBeChecked(root, { source, tag, commit }) {
  if (commit === undefined) return;
  const installed = JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).commit;
  if (installed !== commit) throw new MovedKit(movedKit(source, tag, commit, installed));
}

/** Runs the pinned installer on the kit at `tag` while the lock names `source`, reading it from `snapshot`; only the owner's kit, which is not checked, installs with none. */
function runInstaller(root, source, tag, snapshot) {
  const run = () => runKit(['install', '--from', source, '--ref', tag], root);
  if (snapshot !== undefined) return fromSnapshot(snapshot, source, run);
  if (!isOwnersKit(source)) throw new SetupError(`the setup holds no snapshot of the checked kit at ${tag} of ${source}, and the kit was not installed`);
  return run();
}

/** The paths the kit commit holds: the lock, every kit file the lock names, and the paths the installer says it replaced or seeded. */
function kitPaths(root, out) {
  const files = Object.keys(JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).files);
  return [...new Set([LOCK_FILE, ...files, ...listedAs(out, 'replaced'), ...listedAs(out, 'seeded')])];
}

/** Runs the pinned installer on the kit of `target`, after the stop at a kit file the project ignores, and says at once the line on the machine's queue command, which no undo takes back; answers its other lines, the paths the kit commit holds and those of them that run. */
export function installByManifest(root, { source, tag, commit, snapshot, ships }, before, undo, say) {
  mustNotBeIgnored(root, ships?.kit ?? []);
  const stateLine = stateLinePaths(root);
  undo.afterSwitch = holdStateLine(root, stateLine);
  const { code, out, err } = runInstaller(root, source, tag, snapshot);
  if (code !== 0) throw new SetupError(err.join(' '));
  out.filter(isPlaced).forEach(sayingOf(source, say));
  Object.assign(undo, installedPaths(root, out, before, stateLine));
  mustBeChecked(root, { source, tag, commit });
  const paths = [...kitPaths(root, out), ...committedOf(root, stateLine)];
  return { out: out.filter((line) => !isPlaced(line)), paths, running: (ships?.runs ?? []).filter((path) => paths.includes(path)) };
}
