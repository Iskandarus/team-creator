// The owner's kit installed by the installer of the version it installs, run from that version's files: it may create the agent files the version ships by its manifest and no other file of the team, and the agent files it ships stop the setup before any write where the team or the project holds them.

import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { onDisk, sameContent as hasHash } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { trackedFiles } from '../../../build/git.mjs';
import { shippedAgents } from '../../../build/spec/project/kit-agents.mjs';
import { isOwnersKit } from '../../kit-check/named.mjs';
import { localPlace, teamPlace } from '../../kit-check/profile/project/places.mjs';
import { SetupError } from '../../state.mjs';
import { contentAt, heldBack, heldPaths, holdFiles, mustLeaveHeld, recordPaths, sameContent } from '../command/instructions/held.mjs';

const guarded = (path) => teamPlace(path) || localPlace(path);

/** The files and links of `root` in the team's places and among the personal files of Claude Code, read only in the folders that are such places or lie on the way to one. */
function guardedFiles(root) {
  const found = new Map();
  const walk = (path) => {
    const stat = lstatSync(join(root, path), { throwIfNoEntry: false });
    if (stat === undefined || !guarded(path)) return;
    if (stat.isDirectory()) for (const name of readdirSync(join(root, path))) walk(`${path}/${name}`);
    else found.set(path, true);
  };
  for (const name of readdirSync(root)) walk(name);
  return found;
}

/** The agent files the kit of `ships`, as `checkTag` answers them, gives a project. */
const agentsOf = (ships) => shippedAgents([...ships.kit, ...ships.seeds]);

/** Stops before any write when an agent file the owner's kit of `target` ships is a file the creator's record lists, or one the project tracks with other bytes than the kit's. */
export function refuseShippedAgents(root, { source, tag, ships }) {
  if (ships === undefined || !isOwnersKit(source)) return;
  const record = new Set(recordPaths(root));
  const tracked = new Set(trackedFiles(root));
  const kit = `the kit at ${tag} of ${source} ships`;
  for (const path of agentsOf(ships)) {
    if (record.has(path)) throw new SetupError(`${kit} ${path}, which the team's record lists as the team's: an edit gives the role another name first, and nothing was written`);
    const disk = onDisk(root, path);
    if (tracked.has(path) && !(disk.kind === 'file' && hasHash(disk.bytes, ships.hashes.get(path)))) throw new SetupError(`${kit} ${path}, which the project tracks as its own with other bytes: the owner renames or removes it first, and nothing was written`);
  }
}

const linesOf = (text) => String(text ?? '').split(/\r?\n/).filter(Boolean);

/** The exit code of a run, and its lines as the pinned installer answers them: a failure in the installer's own words from its first such line on, any other in one line. */
function answerOf(result, tag) {
  const out = linesOf(result.stdout);
  const err = linesOf(result.stderr);
  if (result.status === 0) return { code: 0, out, err };
  const own = result.status === 1 ? err.findIndex((line) => line.startsWith('kit: ')) : -1;
  return { code: result.status ?? 1, out, err: own !== -1 ? err.slice(own) : [`the kit's installer of ${tag} ${result.error ? `could not start: ${result.error.message}` : `exited with ${result.status ?? result.signal}: ${err.at(-1) ?? 'no line'}`}`] };
}

/** Runs the installer of the owner's kit of `target`, `{source, tag, installer, ships}`, in the project at `root`; answers its exit code and lines, `written`, what it left at each file of the team's places and the personal ones it created or changed, and `mustLeaveTeam`, which stops at any of those but the agent files the version ships it created with the kit's bytes where the creator's record lists none; `undo.putBack` gets the call that puts the others it changed outside git back as they were. */
export function runOwnInstaller(root, { source, tag, installer, ships }, undo) {
  const held = holdFiles(root, guardedFiles(root));
  const result = spawnSync(process.execPath, [realpathSync(installer), 'install', '--from', source, '--ref', tag], { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 28 });
  const paths = heldPaths(held, guardedFiles(root));
  const written = new Map(paths.map((path) => [path, contentAt(root, path)]).filter(([path, content]) => !sameContent(held.bytes.get(path) ?? null, content)));
  const agents = new Set(agentsOf(ships));
  const shipped = (path) => agents.has(path) && !held.record.has(path) && (held.bytes.get(path) ?? null) === null && Buffer.isBuffer(written.get(path)) && hasHash(written.get(path), ships.hashes.get(path));
  const tracked = new Set(trackedFiles(root));
  undo.putBack = () => heldBack(root, held, [...written.keys()].filter((path) => !tracked.has(path) && !shipped(path)), { secure: (path, had, mode) => undo.copies.secure(path, had, mode) });
  const mustLeaveTeam = () => mustLeaveHeld(root, `of ${tag}`, held, paths.filter((path) => !shipped(path)), { changed: [] });
  return { ...answerOf(result, tag), written: new Map([...written].filter(([, content]) => content !== null && content !== 'folder')), mustLeaveTeam };
}
