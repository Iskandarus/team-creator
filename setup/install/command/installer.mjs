// The kit of a profile installed by its own installer: the program `install.run` names, run once in the project with its input closed after the owner's go, and the files it wrote taken from what changed there.

import { chmodSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CONFIG_FILE } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { Refusal } from '../../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { pathProblem } from '../../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { LOCK_FILE, TEAM_RECORD, lockBytes, teamRecordPaths } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { sha256 } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { gitCommonDir, ignoredNames, trackedFiles } from '../../../build/git.mjs';
import { hides } from '../../kit-check/profile/state.mjs';
import { SetupError } from '../../state.mjs';
import { ignoredStop } from '../texts.mjs';
import { gitFolderBack, keepGitFolder } from './git-folder.mjs';
import { programOf } from './program.mjs';
import { differences, filesUnder, keepIgnored } from './project-files.mjs';
import { indexChanged, refsMoved } from './refs.mjs';
import { INSTALLER_LIMIT, runWithin } from './run/run.mjs';
import { STOP_WAIT_SECONDS } from './run/tree.mjs';
import { settingsChanged } from './settings.mjs';

export const OUTSIDE_LINE = 'Steps outside the project, for the owner to run by hand; the setup runs none of them:';

/** The lines that name the steps `outside` the project for the owner, none for none. */
export const outsideLines = (outside) => (outside.length === 0 ? [] : [OUTSIDE_LINE, ...outside.map((step) => `- ${step}`)]);

/** The stop of a run without the owner's go on a kit its own installer `run` installs. */
export const noGo = ({ run, tag, source }) => `The kit is installed by its own installer, which the setup runs only after the owner's go: ${run}, at ${tag} of ${source}. Run the setup again with --run-installer once the owner says go; nothing was changed.`;

/** The note of a stop that could not confirm the installer's processes had all ended before the undo. */
const LINGERING = `some of its processes had not ended within ${STOP_WAIT_SECONDS} s, and the undo ran beside them`;

const failure = (run, problem) => new SetupError(`the kit's installer ${run} ${problem}`);

/** The stop at an installer that changed the team's own files, which a second run with it meets again. */
class TeamFilesChanged extends SetupError {
  secondRun = 'stops the same way until the installer or the team changes';
}

/** Whether `path` lies where a kit never writes, in any case: under .claude/agents/, or at or under CLAUDE.md or the configuration at the root; .claude and .claude/agents themselves when they are no folder. */
function teamPlace(path) {
  const low = path.toLowerCase();
  return low === '.claude' || low === '.claude/agents' || low.startsWith('.claude/agents/') || low === 'claude.md' || low.startsWith('claude.md/') || low === CONFIG_FILE.toLowerCase() || low.startsWith(`${CONFIG_FILE.toLowerCase()}/`);
}

/** The paths of the creator's record on disk with the record itself, refused as a SetupError when the record cannot be read or names a path outside the project. */
function recordPaths(root) {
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
function contentAt(root, path) {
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

const sameContent = (a, b) => a === b || (Buffer.isBuffer(a) && Buffer.isBuffer(b) && a.equals(b));

/** The team's files of `root` before the installer runs, each with what lies there: the record and every path it lists, and of `files` on disk those where a kit never writes. */
const teamFiles = (root, files) => new Map([...new Set([...recordPaths(root), ...[...files.keys()].filter(teamPlace)])].map((path) => [path, contentAt(root, path)]));

/** Whether a folder `path` lies in under `root` is a link, up to the first that is no folder on disk. */
function linkedParent(root, path) {
  const parts = path.split('/');
  for (let count = 1; count < parts.length; count += 1) {
    const stat = lstatSync(join(root, ...parts.slice(0, count)), { throwIfNoEntry: false });
    if (stat === undefined) return false;
    if (stat.isSymbolicLink()) return true;
    if (!stat.isDirectory()) return false;
  }
  return false;
}

/** Puts each of `paths` in `root` back as `team` holds it, by its bytes rather than by what git sees, and removes a file or link at those the team did not hold, never a folder there nor a path under a linked folder; answers those it could not put back. */
function teamBack(root, team, paths) {
  const failed = [];
  for (const path of paths) {
    const held = team.get(path) ?? null;
    if (held === 'folder') continue;
    const file = join(root, path);
    try {
      if (linkedParent(root, path)) throw new Error(`a folder of ${path} is a link`);
      const now = contentAt(root, path);
      if (sameContent(held, now) || (held === null && now === 'folder')) continue;
      rmSync(file, { recursive: now === 'folder', force: true });
      if (held === null) continue;
      mkdirSync(dirname(file), { recursive: true });
      if (Buffer.isBuffer(held)) writeFileSync(file, held);
      else symlinkSync(held.slice('link '.length), file);
    } catch {
      failed.push(`put back ${path}`);
    }
  }
  return failed;
}

/** The team's paths `team` holds with those of `files` on disk where a kit never writes. */
const teamPaths = (team, files) => [...new Set([...team.keys(), ...[...files.keys()].filter(teamPlace)])];

/** Stops at the team's `paths` the installer changed, removed or created against `team`, naming none that lies under another it names; the same bytes are no change, so the paths `found` changed answer without the team's. */
function mustLeaveTeam(root, run, team, paths, found) {
  const changed = paths.filter((path) => !sameContent(team.get(path) ?? null, contentAt(root, path))).sort();
  if (changed.length === 0) return { ...found, changed: found.changed.filter((path) => !team.has(path)) };
  const named = changed.filter((path) => !changed.some((other) => path.startsWith(`${other}/`)));
  throw new TeamFilesChanged(`the kit's installer ${run} changed ${named.join(', ')}, files of the team, which change only through the creator's edit`);
}

/** Whether `path` lies in a state folder of the kit, as git reads that line of the project's .gitignore. */
const inState = (path, state) => state.some((folder) => hides(folder, path));

function hashOf(root, path) {
  const file = join(root, path);
  return sha256(lstatSync(file).isSymbolicLink() ? Buffer.from(readlinkSync(file)) : readFileSync(file));
}

/** The paths the installer wrote that the kit commit takes: what it created and git does not ignore, and the tracked files it changed; a lock of its own, an ignored file of the project it changed or an ignored path it created outside the kit's state folders stops the setup. */
function written(root, run, { created, changed }, { tracked, state }) {
  if (created.includes(LOCK_FILE) || changed.includes(LOCK_FILE)) throw failure(run, `wrote ${LOCK_FILE}, where the setup keeps the lock of the kit`);
  const owners = changed.filter((path) => !tracked.has(path));
  const ignored = new Set(ignoredNames(root, [...created, ...owners]));
  const refused = (paths) => paths.filter((path) => ignored.has(path) && !inState(path, state));
  const had = refused(owners);
  if (had.length > 0) throw failure(run, `changed ${had.join(', ')}, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file`);
  const shipped = refused(created);
  if (shipped.length > 0) throw new SetupError(ignoredStop(shipped));
  return { files: created.filter((path) => !ignored.has(path)), changed: changed.filter((path) => tracked.has(path)) };
}

/** The stop at what the installer changed in the git folder `kept` holds that the setup does not take: a local setting but the hooks, info/exclude and core.hooksPath, which it reads first, a commit or a ref, and the index; answers the local settings that stay. */
function mustLeaveGitFolder(root, run, kept) {
  const { barred, named } = settingsChanged(root, kept.settings);
  if (barred.length > 0) throw failure(run, `changed local git settings the setup does not take: ${barred.join(', ')}; the owner makes such a setting by hand`);
  const { moved, commit } = refsMoved(root, kept);
  if (commit) throw failure(run, 'made a commit of its own, which the setup does not take');
  if (moved.length > 0) throw failure(run, `made, moved or deleted ${moved.join(', ')}, which the setup does not take`);
  if (indexChanged(root, kept)) throw failure(run, 'staged changes of its own, which the setup does not take');
  return named;
}

/** Gives the plain files of `files` in `root` the mode they take, on disk too: running, by the mode the kit's tree `modes()` gives them or since a command of the profile runs them (`runs`), and `still`, those the tree holds as files that do not run. */
function modesOn(root, files, { modes: modesOf = () => new Map(), runs = [] }) {
  const modes = modesOf();
  const plain = files.filter((path) => lstatSync(join(root, path)).isFile());
  const running = plain.filter((path) => runs.includes(path) || modes.get(path) === true);
  const still = plain.filter((path) => modes.get(path) === false && !running.includes(path));
  for (const path of running) chmodSync(join(root, path), lstatSync(join(root, path)).mode | 0o111);
  for (const path of still) chmodSync(join(root, path), lstatSync(join(root, path)).mode & ~0o111 & 0o7777);
  return { running, still };
}

/** The lines that say what the installer did besides the files of the kit: the tracked files it `changed`, and the `local` git settings no pull request carries. */
function besides(changed, local) {
  const out = [];
  if (changed.length > 0) out.push(`The installer also changed ${changed.join(', ')}, which the project tracks; the kit's pull request holds them.`);
  if (local.length > 0) out.push(`The installer also changed ${local.join(', ')}, local git settings of this clone that the kit's pull request does not carry; the setup ran no hook after the installer.`);
  return out;
}

/** Runs the kit's own installer of `target` in the project at `root` for at most `target.limit` seconds, its lines said as they come, and writes the lock of what it created; `undo` gets what an undo removes and puts back before the installer starts, and `target.quiet` turns hooks off for every git call after the installer started. Answers the lines to say and the paths of the kit commit. */
export async function installByCommand(root, target, undo, say) {
  const { run, source, tag, commit, limit = INSTALLER_LIMIT, state = [], quiet = () => {} } = target;
  const [name, ...args] = run.trim().split(/\s+/);
  const program = programOf(name, root);
  if (program === undefined) throw failure(run, `could not start: ${name} is not a program ${/[\\/]/.test(name) ? 'in the project' : 'on PATH'}`);
  const tracked = new Set(trackedFiles(root));
  const gitFolder = keepGitFolder(root);
  const before = filesUnder(root);
  const team = teamFiles(root, before);
  let paths = [...team.keys()];
  const kept = keepIgnored(root, gitCommonDir(root));
  undo.discard = kept.discard;
  undo.gitBack = (gitOk) => gitFolderBack(root, gitFolder, gitOk);
  undo.putBack = () => [...kept.putBack(differences(before, filesUnder(root)).changed.filter((path) => !tracked.has(path))).map((path) => `put back ${path}`), ...teamBack(root, team, paths)];
  say(`Running the kit's own installer in the project: ${run}`);
  let result;
  let found;
  try {
    result = await runWithin(program, args, root, { seconds: limit, out: say, err: (line) => console.error(line) });
  } finally {
    quiet();
    const after = filesUnder(root);
    paths = teamPaths(team, after);
    found = differences(before, after);
    undo.fresh = found.created;
  }
  if (result.error) throw failure(run, `could not start: ${result.error.message}`);
  if (result.stopped) throw failure(run, `ran longer than ${limit} seconds and was stopped: ${result.last}${result.ended ? '' : `; ${LINGERING}`}`);
  if (result.status !== 0) throw failure(run, `exited with ${result.status ?? result.signal}: ${result.last}`);
  const local = mustLeaveGitFolder(root, run, gitFolder);
  const besideTeam = mustLeaveTeam(root, run, team, paths, found);
  const { files, changed } = written(root, run, besideTeam, { tracked, state });
  writeFileSync(join(root, LOCK_FILE), lockBytes({ source, tag, commit, files: Object.fromEntries(files.map((path) => [path, hashOf(root, path)])) }));
  const out = [`Installed the kit at ${tag} of ${source} by its own installer: ${files.join(', ') || 'no file'}, with its lock ${LOCK_FILE}.`, ...besides(changed, local)];
  return { out, paths: [...files, ...changed, LOCK_FILE], files, changed, local, ...modesOn(root, files, target) };
}
