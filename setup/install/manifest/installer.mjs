// The install of a kit by its manifest: the owner's kit by the installer of the version it installs, any other by the pinned installer run on the kit at its tag, the check that the lock names the checked commit, and the paths the kit commit holds.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runKit } from '../../../.kit/kit/scripts/autopilot/kit/kit.mjs';
import { LOCK_FILE, lockBytes, onDisk } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { MCP_FILE, mcpBytes } from '../../../.kit/kit/scripts/autopilot/kit/seed/mcp.mjs';
import { isOwnersKit } from '../../kit-check/named.mjs';
import { fromSnapshot, movedKit } from '../../kit-tag.mjs';
import { SetupError } from '../../state.mjs';
import { isPlaced, sayingOf } from './machine.mjs';
import { runOwnInstaller } from './own-installer.mjs';
import { installedPaths, listedAs, mustNotBeIgnored } from './paths.mjs';
import { committedOf, holdStateLine, stateLineWrites } from './state-line.mjs';

/** A stop at an installed lock whose commit is not the checked one. */
export class MovedKit extends SetupError {}

/** Refuses an installed lock whose commit is not the one the setup checked, before anything of the kit is staged or committed. */
function mustBeChecked(root, { source, tag, commit }) {
  if (commit === undefined) return;
  const installed = JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).commit;
  if (installed !== commit) throw new MovedKit(movedKit(source, tag, commit, installed));
}

/** Runs the installer on the kit of `target` at its tag while the lock names its source: the owner's kit's own of that version when the target holds it, else the pinned one reading the kit from its `snapshot`, which only the owner's kit, not checked, installs with none. */
function runInstaller(root, target, undo) {
  const { source, tag, snapshot } = target;
  if (target.installer !== undefined) return runOwnInstaller(root, target, undo);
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

/** The MCP servers the pinned installer would write into `root` now, none where the project has the file or they cannot be told before it runs. */
function serversToCome(root) {
  if (onDisk(root, MCP_FILE).kind !== 'absent') return [];
  try {
    return [[MCP_FILE, mcpBytes(root)]];
  } catch {
    return [];
  }
}

/** What the install left at each path it wrote, by path: the hashes of the lock and of the seeds the kit `ships`, the lock as the installer writes it, and `planned`, the bytes known before it ran. */
function leftByInstall(root, out, ships, planned) {
  const lock = JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8'));
  const seeds = listedAs(out, 'seeded').filter((path) => ships?.hashes.has(path)).map((path) => [path, ships.hashes.get(path)]);
  const hashes = [...Object.entries(lock.files), ...seeds].map(([path, hash]) => [path, { hash }]);
  return new Map([...hashes, ...planned, [LOCK_FILE, lockBytes(lock)]]);
}

/** Runs the installer on the kit of `target`, after the stop at a kit file the project ignores, and says at once the line on the machine's queue command, which no undo takes back; a file of the team the installer of the owner's kit wrote stops it once the undo knows every path it wrote. Answers its other lines, the paths the kit commit holds and those of them that run. */
export function installByManifest(root, target, before, undo, say) {
  const { source, tag, commit, ships } = target;
  mustNotBeIgnored(root, ships?.kit ?? []);
  const writes = stateLineWrites(root);
  const stateLine = writes.map(({ path }) => path);
  const planned = [...serversToCome(root), ...writes.map(({ path, bytes }) => [path, bytes])];
  undo.afterSwitch = holdStateLine(root, writes, undo.copies);
  const { code, out, err, written = new Map(), mustLeaveTeam = () => {} } = runInstaller(root, target, undo);
  undo.wrote = new Map([...undo.wrote, ...written]);
  if (code !== 0) {
    undo.fresh = [...written.keys()].filter((path) => !before.exact.has(path));
    throw new SetupError(err.join(' '));
  }
  out.filter(isPlaced).forEach(sayingOf(source, say));
  Object.assign(undo, installedPaths(root, out, before, [...stateLine, ...written.keys()]), { wrote: new Map([...undo.wrote, ...leftByInstall(root, out, ships, planned)]) });
  mustLeaveTeam();
  mustBeChecked(root, { source, tag, commit });
  const paths = [...kitPaths(root, out), ...committedOf(root, stateLine)];
  return { out: out.filter((line) => !isPlaced(line)), paths, running: (ships?.runs ?? []).filter((path) => paths.includes(path)) };
}
