// The kit's pull request: the board number, in autopilot.config.json or the kit's own configuration, and the kit, installed at its tag, copied from its commit or put in place by its own installer, committed on creator/setup-kit, pushed, and proposed into main.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE, onDisk } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { git, trackedFiles, tryGit } from '../build/git.mjs';
import { commitBoard } from './board/commit.mjs';
import { isOwnersKit } from './kit-check/named.mjs';
import { installByCommand } from './install/command/installer.mjs';
import { contentAt } from './install/command/instructions/held.mjs';
import { flaggedBack, heldSince, holdFlagged, trackedBack } from './install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from './install/command/tracked/flags.mjs';
import { copyKit } from './install/copy.mjs';
import { flaggedAmong, refuseFlagged, refuseFlaggedWritten, writtenPaths } from './install/flagged-paths.mjs';
import { MovedKit, installByManifest } from './install/manifest/installer.mjs';
import { offMachine } from './install/manifest/machine.mjs';
import { mustNotBeIgnored, pathsOnDisk, removed } from './install/manifest/paths.mjs';
import { bodyOf, kitCommit, titleOf } from './install/texts.mjs';
import { withShipped } from './kit-tag.mjs';
import { fileTasks, filedLine } from './task-list/append.mjs';
import { SetupError, detailLines, listedAbove, mustGh, namedPaths } from './state.mjs';

export const SETUP_BRANCH = 'creator/setup-kit';

/** Runs `work` with the git options that turn every hook off: an empty folder as core.hooksPath. */
function withHooksOff(work) {
  const noHooks = mkdtempSync(join(tmpdir(), 'creator-no-hooks-'));
  try {
    return work(['-c', `core.hooksPath=${noHooks}`]);
  } finally {
    rmSync(noHooks, { recursive: true, force: true });
  }
}

/** The git arguments that switch to `base` from the setup branch, a mode on disk that differs from the commit's taken for no change. */
const switchTo = (base) => ['-c', 'core.fileMode=false', 'switch', '-q', base];

/** Puts the project back on `base` as the setup branch found it, each step tried whatever the others did and every git call with hooks off: the index back to HEAD, its flagged entries too, and then the tracked files but those `undo.flagged` holds, after the refs and the local git settings `undo.gitBack` puts back, with the index flags the installer set cleared by `undo.flagsOff` and each path of `undo.fresh` removed before the tracked files, so that one whose name differs only in case from a fresh path is back, and the clone's own flags set again by `undo.flagsOn` after them and, when that went, once more after the switch, which drops the one of an entry it replaces, the files `undo.putBack` keeps put back by their bytes, the branch switched off, a mode on disk taken for no change, what `undo.afterSwitch` puts back, told whether git switched, the flagged files `undo.atRisk` names before the first step, those the kit or its installer could have written, put back as held, whatever the switch answered, and the branch deleted; answers the steps that failed, each once, `listed`, the paths those steps name in short, and whether the branch is gone. */
const undoBranch = (root, base, undo, before) => withHooksOff((off) => undoSteps(root, base, undo, before, (args, input) => tryGit([...off, ...args], root, input).ok));

export function undoSteps(root, base, { fresh: written, gitBack = () => [], flagsOff = () => [], flagsOn, putBack = () => [], afterSwitch = () => [], flagged, atRisk = () => [...flagged.bytes.keys()] }, before, gitOk) {
  const risked = atRisk();
  const failed = gitBack(gitOk);
  const step = (args, what) => {
    const done = gitOk(args);
    if (!done) failed.push(what);
    return done;
  };
  step(['restore', '-q', '--staged', '--ignore-skip-worktree-bits', '--', '.'], 'unstage the kit');
  const listed = [];
  failed.push(...flagsOff(gitOk, listed));
  const stuck = written.filter((path) => !removed(root, path, before));
  if (!trackedBack(root, flagged, gitOk)) failed.push('put back the tracked files');
  const unset = flagsOn(gitOk, listed);
  failed.push(...unset);
  if (stuck.length > 0) failed.push(`remove ${namedPaths(stuck)}`);
  listed.push(...listedAbove(stuck));
  failed.push(...putBack());
  const switched = step(switchTo(base), `switch back to ${base}`);
  failed.push(...afterSwitch(switched));
  if (unset.length === 0) failed.push(...flagsOn(gitOk, listed));
  failed.push(...flaggedBack(root, flagged, risked));
  step(['branch', '-q', '-D', SETUP_BRANCH], `delete the branch ${SETUP_BRANCH}`);
  return { failed: [...new Set(failed)], listed, branchRemoved: !gitOk(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`]) };
}

/** Stages exactly `paths`, each taken as a name and never as a pattern. */
function stage(root, paths) {
  const added = tryGit(['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'], root, paths.join('\0'));
  if (!added.ok) throw new Error(`git add failed: ${added.stderr.split('\n').slice(-3).join(' ')}`);
}

/** The names of the hooks git and the programs that ship with it run. */
const HOOK_NAMES = new Set([
  'applypatch-msg', 'pre-applypatch', 'post-applypatch', 'pre-commit', 'pre-merge-commit', 'prepare-commit-msg', 'commit-msg', 'post-commit', 'pre-rebase', 'post-checkout', 'post-merge', 'pre-push',
  'pre-receive', 'update', 'proc-receive', 'post-receive', 'post-update', 'reference-transaction', 'push-to-checkout', 'pre-auto-gc', 'post-rewrite', 'sendemail-validate', 'fsmonitor-watchman',
  'p4-changelist', 'p4-prepare-changelist', 'p4-post-changelist', 'p4-pre-submit', 'post-index-change',
]);

/** Whether `content`, as contentAt answers it, at `path` is a script under the name of a git hook. */
const isHook = (path, content) => HOOK_NAMES.has(posix.basename(path)) && Buffer.isBuffer(content) && content.subarray(0, 2).equals(Buffer.from('#!'));

/** Gives the staged `paths` the mode `flag` of git update-index --chmod names, the paths fed on stdin. */
function chmodStaged(root, flag, paths) {
  if (paths.length === 0) return;
  const changed = tryGit(['update-index', '-z', `--chmod=${flag}`, '--stdin'], root, paths.join('\0'));
  if (!changed.ok) throw new Error(`git update-index --chmod=${flag} failed: ${changed.stderr.split('\n').slice(-3).join(' ')}`);
}

/** Stages the modes of the kit commit: the files `running` and the git hooks among `contents`, what the install left at each staged path, run, and the others of `still` do not; a tracked file of the project the kit's own installer `changed` keeps its mode. */
function stageModes(root, contents, { running, still = [], changed = [] }) {
  const projects = new Set(changed);
  const hooks = [...contents].filter(([path, content]) => !projects.has(path) && isHook(path, content)).map(([path]) => path);
  const runs = new Set([...running, ...hooks]);
  chmodStaged(root, '+x', [...runs]);
  chmodStaged(root, '-x', still.filter((path) => !runs.has(path)));
}

/** Copies the files of the kit of `target` and writes its lock, each path that was not on disk before taken away by an undo. */
function installByCopy(root, { source, tag, commit, files }, undo) {
  undo.fresh = [...files.keys(), LOCK_FILE].filter((path) => onDisk(root, path).kind === 'absent');
  const { written, running } = copyKit(root, files, { source, tag, commit, lock: LOCK_FILE });
  return { out: [`Copied the kit at ${commit} of ${source}: ${[...files.keys()].join(', ')}, with its lock ${LOCK_FILE}.`], paths: written, running };
}

/** Installs the kit of `target` by its way, its installer kept off the machine's queue command unless the kit is the owner's; answers its lines, the paths of the kit commit and those of them that run. */
async function installed(root, target, before, undo, say) {
  if (target.way === 'copy') return installByCopy(root, target, undo);
  return offMachine(target.source, async () => (target.way === 'command' ? { running: [], ...(await installByCommand(root, target, undo, say)) } : installByManifest(root, target, before, undo, say)));
}

/** Stages `paths` and commits what is staged with `message`, with the hooks off for a kit whose files the setup copied or whose own installer ran, since its hooks may be in place. */
function commitKit(root, target, message, paths = []) {
  if (paths.length > 0) stage(root, paths);
  const commit = ['commit', '-q', '-m', message];
  if (target.way === 'copy' || target.way === 'command') withHooksOff((off) => git([...off, ...commit], root));
  else git(commit, root);
}

/** Installs the kit of `target` on the setup branch, the board number first and the first tasks last; before each of the three, and after the install, it stops at a flagged file one of them writes, `written` the paths known before, with what `undo` holds of the flagged files brought up to now; `undo.wrote` gets what the setup and the install left at each path they wrote. */
async function install(root, raw, target, before, undo, written, say) {
  const stopAtFlagged = (made) => {
    undo.hold();
    refuseFlaggedWritten(root, written, made);
  };
  stopAtFlagged();
  if (target.board !== null) {
    undo.wrote = commitBoard(root, raw, target, (message) => commitKit(root, target, message));
    stopAtFlagged();
  }
  const done = await installed(root, target, before, undo, say);
  const { paths } = done;
  const left = new Map(paths.map((path) => [path, contentAt(root, path)]));
  undo.wrote = new Map([...undo.wrote, ...left]);
  stopAtFlagged(paths);
  mustNotBeIgnored(root, paths);
  stage(root, paths);
  stageModes(root, left, done);
  commitKit(root, target, kitCommit(target));
  if (target.list) stopAtFlagged();
  return { ...done, tasks: target.list ? fileTasks(root, target.list, (paths, message) => commitKit(root, target, message, paths)) : null };
}

function openPullRequest(root, base, title, text) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-setup-pr-'));
  try {
    const file = join(folder, 'body.md');
    writeFileSync(file, text);
    return mustGh(['pr', 'create', '--base', base, '--head', SETUP_BRANCH, '--title', title, '--body-file', file], root).split('\n').pop().trim();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What a second run does after the undo of an install stopped by `error`, the setup branch removed. */
const secondRun = (error) => error?.secondRun ?? (error instanceof MovedKit ? 'checks the kit again' : 'installs the kit again');

/** The line of the stop of `error` with what the undo, or the switch back of a kit committed whole, left: whether the branch went, each step that failed and the paths it kept in doubt. */
export function stopAfterUndo(error, branchRemoved, failed, doubtful) {
  const notes = [branchRemoved ? `the branch ${SETUP_BRANCH} was removed, and a second run ${secondRun(error)}` : `the branch ${SETUP_BRANCH} is kept, and a second run stops at it until the owner deletes it`];
  notes.push(...failed.map((step) => `the setup could not ${step}`));
  if (doubtful.length > 0) notes.push(`the setup kept ${namedPaths(doubtful)}, which may have been on disk before it ran, and the owner removes those of them the kit wrote before a second run`);
  return [error instanceof SetupError ? error.message : `The setup stopped: ${detailLines(error.message)}`, ...notes].join('; ');
}

/** What the record keeps of a kit installed otherwise than by its manifest: its way, and the files it copied or its installer wrote, with the local git settings that installer changed. */
function recordedWay(target, { files, changed, local }) {
  if (target.way === 'copy') return { way: 'copy', files: [...target.files.keys()] };
  if (target.way === 'command') return { way: 'command', run: target.run, files, changed, local };
  return {};
}

async function makeBranch(root, base, raw, target, { state, save }, say) {
  const written = writtenPaths(root, target, target.own);
  refuseFlagged(root, written, 'nothing was written in the project');
  const before = pathsOnDisk(root);
  const undo = {
    fresh: [],
    doubtful: [],
    wrote: new Map(),
    flagged: holdFlagged(root),
    hold: (index) => {
      undo.flagged = heldSince(root, undo.flagged, undo.wrote, index);
    },
    flagsOn: (gitOk, listed) => clearedFlagsOn(root, undo.flagged, gitOk, listed),
    atRisk: () => flaggedAmong(root, [...undo.flagged.bytes.keys()], written),
  };
  git(['switch', '-q', '-c', SETUP_BRANCH], root);
  let done;
  try {
    done = await install(root, raw, target, before, undo, written, say);
  } catch (error) {
    const { failed, listed, branchRemoved } = undoBranch(root, base, undo, before);
    throw new SetupError(stopAfterUndo(error, branchRemoved, failed, undo.doubtful), [...(error instanceof SetupError ? error.listed : []), ...listed, ...listedAbove(undo.doubtful)]);
  } finally {
    undo.discard?.();
  }
  const switched = tryGit(switchTo(base), root);
  if (!switched.ok) throw new SetupError(stopAfterUndo(new SetupError(`The kit is committed on ${SETUP_BRANCH}, and nothing was pushed`), false, [`switch back to ${base}: ${detailLines(switched.stderr)}`], []));
  state.kit = { tag: target.tag, source: target.source, commit: target.commit, ...recordedWay(target, done), ...(done.tasks ? { tasks: done.tasks } : {}), summary: done.out[0], pushed: false, pr: null };
  save();
  for (const line of done.out) say(line);
  if (done.tasks) say(filedLine(done.tasks, SETUP_BRANCH));
}

/** Whether the project at `root` has the setup branch. */
export const setupBranchExists = (root) => tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`], root).ok;

/** The lock on the setup branch, or null when the branch holds none that parses. */
function lockOnBranch(root) {
  const shown = tryGit(['show', `refs/heads/${SETUP_BRANCH}:${LOCK_FILE}`], root);
  if (!shown.ok) return null;
  try {
    return JSON.parse(shown.stdout);
  } catch {
    return null;
  }
}

/** Refuses a kept setup branch whose lock does not name the recorded source, tag and, when the record holds one, commit. */
function mustHoldRecordedKit(root, { source, tag, commit }) {
  const lock = lockOnBranch(root);
  if (lock?.source === source && lock?.tag === tag && (commit == null || lock?.commit === commit)) return;
  const recorded = `${source} at ${tag ?? commit}${commit == null || tag === null ? '' : `, commit ${commit}`}`;
  throw new SetupError(`The branch ${SETUP_BRANCH} does not hold the kit this setup recorded (${recorded}): nothing was pushed; the owner deletes the branch with git branch -D ${SETUP_BRANCH}, and runs the setup again`);
}

/** Commits the board number and the kit on creator/setup-kit, pushes it and opens its pull request, unless the record or main already holds them; once a kit's own installer ran, in this run or before, `target.quiet` runs every git call with no hook and no file system monitor. */
export async function proposeKit({ root, base, raw, target, record, guide, registration = [], say }) {
  const { state, save } = record;
  if (state.kit?.way === 'command') target.quiet?.();
  if (trackedFiles(root).includes(LOCK_FILE)) {
    say(`The kit is on ${base} already: ${LOCK_FILE} is committed there.`);
    return;
  }
  if (state.kit?.pr) {
    say(`The kit's pull request is open: ${state.kit.pr}`);
    return;
  }
  const exists = setupBranchExists(root);
  if (exists && !state.kit) throw new SetupError(`The branch ${SETUP_BRANCH} already exists and this setup did not make it; delete it or merge its pull request first.`);
  if (exists) mustHoldRecordedKit(root, state.kit);
  else await makeBranch(root, base, raw, target.installs === false && isOwnersKit(target.source) ? withShipped(target) : target, record, say);
  if (!tryGit(['remote', 'get-url', 'origin'], root).ok) {
    say(`The project has no remote origin: the branch ${SETUP_BRANCH} holds the kit, and the owner pushes it and opens the pull request.`);
    return;
  }
  const pushed = tryGit(['push', '-q', '-u', 'origin', `${SETUP_BRANCH}:${SETUP_BRANCH}`], root);
  if (!pushed.ok) throw new SetupError(`git push of ${SETUP_BRANCH} failed: ${pushed.stderr.split('\n').slice(-2).join(' ')}; the branch is kept, and a second run pushes it again.`);
  state.kit.pushed = true;
  save();
  state.kit.pr = openPullRequest(root, base, titleOf({ way: state.kit.way, board: target.board }), bodyOf({ ...state.kit, board: target.board, boardFile: target.kitBoard?.path ?? CONFIG_FILE, loaded: target.loaded, updates: target.updates, guide, registration }));
  save();
  say(`Opened the kit's pull request: ${state.kit.pr}`);
}
