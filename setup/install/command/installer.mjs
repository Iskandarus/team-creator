// The kit of a profile installed by its own installer: the program `install.run` names, run once in the project with its input closed after the owner's go, and the files it wrote taken from what changed there.

import { chmodSync, lstatSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCK_FILE, lockBytes } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { sha256 } from '../../../.kit/kit/scripts/autopilot/kit/source.mjs';
import { ignoredNames, trackedFiles } from '../../../build/git.mjs';
import { hides } from '../../kit-check/profile/state.mjs';
import { SetupError, listedAbove, namedPaths } from '../../state.mjs';
import { shippedBy } from '../../undo/wrote.mjs';
import { ignoredStop } from '../texts.mjs';
import { gitFolderBack, keepGitFolder } from './git-folder.mjs';
import { heldBack, heldPaths, holdFiles, mustLeaveHeld } from './instructions/held.mjs';
import { sayingOf } from '../manifest/machine.mjs';
import { sharedWritten } from '../../kit-check/profile/project/places.mjs';
import { programOf } from './program.mjs';
import { differences, differingFromHead, filesUnder, keepOwners } from './project-files.mjs';
import { indexChanged, refsMoved } from './refs.mjs';
import { INSTALLER_LIMIT, runWithin } from './run/run.mjs';
import { STOP_WAIT_SECONDS } from './run/tree.mjs';
import { settingsChanged } from './settings.mjs';
import { mustLeaveFlagged } from './tracked/flagged.mjs';
import { addedFlagsOff } from './tracked/flags.mjs';

export const OUTSIDE_LINE = 'Steps outside the project, for the owner to run by hand; the setup runs none of them:';

/** The lines that name the steps `outside` the project for the owner, none for none. */
export const outsideLines = (outside) => (outside.length === 0 ? [] : [OUTSIDE_LINE, ...outside.map((step) => `- ${step}`)]);

/** The stop of a run without the owner's go on a kit its own installer `run` installs. */
export const noGo = ({ run, tag, source }) => `The kit is installed by its own installer, which the setup runs only after the owner's go: ${run}, at ${tag} of ${source}. Run the setup again with --run-installer once the owner says go; nothing was changed.`;

/** The note of a stop that could not confirm the installer's processes had all ended before the undo. */
const LINGERING = `some of its processes had not ended within ${STOP_WAIT_SECONDS} s, and the undo ran beside them`;

const failure = (run, problem, listed = []) => new SetupError(`the kit's installer ${run} ${problem}`, listed);

/** Whether `path` lies in a state folder of the kit, as git reads that line of the project's .gitignore. */
const inState = (path, state) => state.some((folder) => hides(folder, path));

function hashOf(root, path) {
  const file = join(root, path);
  return sha256(lstatSync(file).isSymbolicLink() ? Buffer.from(readlinkSync(file)) : readFileSync(file));
}

/** The paths the installer wrote that the kit commit takes: what it created and git does not ignore, and the tracked files whose content it changed; a lock of its own, an ignored file of the project it changed or an ignored path it created outside the kit's state folders stops the setup. */
function written(root, run, { created, changed }, { tracked, state }) {
  if (created.includes(LOCK_FILE) || changed.includes(LOCK_FILE)) throw failure(run, `wrote ${LOCK_FILE}, where the setup keeps the lock of the kit`);
  const owners = changed.filter((path) => !tracked.has(path));
  const ignored = new Set(ignoredNames(root, [...created, ...owners]));
  const refused = (paths) => paths.filter((path) => ignored.has(path) && !inState(path, state));
  const had = refused(owners);
  if (had.length > 0) throw failure(run, `changed ${namedPaths(had)}, which the project ignores and had before it ran; the setup put back what the project had there and takes no such file`, listedAbove(had));
  const shipped = refused(created);
  if (shipped.length > 0) throw ignoredStop(shipped);
  const differing = differingFromHead(root);
  return { files: created.filter((path) => !ignored.has(path)), changed: changed.filter((path) => tracked.has(path) && differing.has(path)) };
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

/** Gives the plain files of `files` in `root` the mode they take, on disk too: running, by the mode the kit's `tree` gives them or since a command of the profile runs them (`runs`), and `still`, those the tree holds as files that do not run. */
function modesOn(root, files, tree, { runs = [] }) {
  const plain = files.filter((path) => lstatSync(join(root, path)).isFile());
  const running = plain.filter((path) => runs.includes(path) || tree.get(path)?.runs === true);
  const still = plain.filter((path) => tree.get(path)?.runs === false && !running.includes(path));
  for (const path of running) chmodSync(join(root, path), lstatSync(join(root, path)).mode | 0o111);
  for (const path of still) chmodSync(join(root, path), lstatSync(join(root, path)).mode & ~0o111 & 0o7777);
  return { running, still };
}

/** The lines that say what the installer did besides the files of the kit: the tracked files it `changed`, the `local` git settings no pull request carries, and the shared files every agent reads among those and the `files` it created. */
function besides(files, changed, local) {
  const out = [];
  if (changed.length > 0) out.push(`The installer also changed ${changed.join(', ')}, which the project tracks; the kit's pull request holds them.`);
  if (local.length > 0) out.push(`The installer also changed ${local.join(', ')}, local git settings of this clone that the kit's pull request does not carry; the setup ran no hook after the installer.`);
  const shared = sharedWritten(files, changed);
  if (shared.length > 0) out.push(`The installer also wrote ${shared.join(', ')}, which every agent of the team reads; read them before the merge.`);
  return out;
}

/** What changed in the project at `root` since `before`, as differences answers it, every file of a folder that cannot be listed among the `changed`, with `after`, the files now, and `unlisted`, those folders. */
function changesSince(root, before) {
  const unlisted = [];
  const after = filesUnder(root, unlisted);
  return { ...differences(before, after), after, unlisted };
}

/** `folder` of the project as a line names it, an empty path the project itself. */
const folderName = (folder) => (folder === '' ? 'the project' : folder);

/** Puts back from the copy on disk each file of `ignored` that differs from it, once the bytes found there are kept; answers the steps that failed, one for each of `changed` the copy does not hold among them. */
function ignoredBack(root, { copies }, ignored, changed) {
  const paths = new Set([...ignored.filter((path) => !copies.kept.holds(path)), ...changed]);
  return [...paths].filter((path) => !copies.restore(path)).map((path) => `put back ${path}`);
}

/** Runs the kit's own installer of `target` in the project at `root` for at most `target.limit` seconds, its lines said as they come, and writes the lock of what it created; `undo` gets what an undo removes and puts back, and its copies on disk, before the installer starts, and `target.quiet` turns hooks off for every git call after the installer started. Answers the lines to say and the paths of the kit commit. */
export async function installByCommand(root, target, undo, say) {
  const { run, source, tag, commit, limit = INSTALLER_LIMIT, state = [], quiet = () => {}, tree: treeOf = () => new Map() } = target;
  const [name, ...args] = run.trim().split(/\s+/);
  const program = programOf(name, root);
  if (program === undefined) throw failure(run, `could not start: ${name} is not a program ${/[\\/]/.test(name) ? 'in the project' : 'on PATH'}`);
  const tree = treeOf();
  const tracked = new Set(trackedFiles(root));
  const before = filesUnder(root);
  const held = holdFiles(root, before);
  let paths = [...held.bytes.keys()];
  const gitFolder = keepGitFolder(root);
  undo.hold(gitFolder.index);
  const { kept } = undo.copies;
  const ignored = keepOwners(root, kept, { flagged: undo.flagged, held, tracked });
  undo.unchecked = true;
  undo.shipped = shippedBy(tree);
  undo.changed = () => changesSince(root, before).changed;
  undo.atRisk = () => [...undo.flagged.bytes.keys()];
  undo.gitBack = (gitOk) => gitFolderBack(root, gitFolder, gitOk);
  undo.flagsOff = (gitOk, listed) => addedFlagsOff(root, gitFolder, gitOk, listed);
  undo.putBack = () => {
    const { changed, unlisted } = changesSince(root, before);
    const seen = changed.filter((path) => !tracked.has(path) && !held.bytes.has(path) && !unlisted.some((folder) => folder === '' || path.startsWith(`${folder}/`)));
    const heldFailed = heldBack(root, held, paths, { secure: (path, had, mode) => undo.copies.secure(path, tracked.has(path) ? undefined : had, mode) }, [...tracked]);
    return [...unlisted.map((folder) => `list the files of ${folderName(folder)}`), ...ignoredBack(root, undo, ignored, seen), ...heldFailed];
  };
  say(`Running the kit's own installer in the project: ${run}`);
  let result;
  let found;
  try {
    result = await runWithin(program, args, root, { seconds: limit, out: sayingOf(source, say), err: sayingOf(source, (line) => console.error(line)) });
  } finally {
    quiet();
    found = changesSince(root, before);
    paths = heldPaths(held, found.after);
    undo.fresh = found.created;
  }
  if (result.error) throw failure(run, `could not start: ${result.error.message}`);
  if (result.stopped) throw failure(run, `ran longer than ${limit} seconds and was stopped: ${result.last}${result.ended ? '' : `; ${LINGERING}`}`);
  if (result.status !== 0) throw failure(run, `exited with ${result.status ?? result.signal}: ${result.last}`);
  if (found.unlisted.length > 0) throw failure(run, `left ${found.unlisted.map(folderName).join(', ')} so that the setup cannot list its files`);
  const local = mustLeaveGitFolder(root, run, gitFolder);
  const unheld = mustLeaveHeld(root, run, held, paths, found);
  mustLeaveFlagged(root, run, undo.flagged);
  undo.unchecked = false;
  const { files, changed } = written(root, run, unheld, { tracked, state });
  if (!before.has(LOCK_FILE)) undo.fresh = [...found.created, LOCK_FILE];
  const lock = lockBytes({ source, tag, commit, files: Object.fromEntries(files.map((path) => [path, hashOf(root, path)])) });
  undo.wrote = new Map([...undo.wrote, [LOCK_FILE, lock]]);
  writeFileSync(join(root, LOCK_FILE), lock);
  const out = [`Installed the kit at ${tag} of ${source} by its own installer: ${files.join(', ') || 'no file'}, with its lock ${LOCK_FILE}.`, ...besides(files, changed, local)];
  return { out, paths: [...files, ...changed, LOCK_FILE], files, changed, local, ...modesOn(root, files, tree, target) };
}
