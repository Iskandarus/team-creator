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
import { differingFromHead } from './install/command/project-files.mjs';
import { heldSince, holdFlagged } from './install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from './install/command/tracked/flags.mjs';
import { copyKit, lockOfCopy } from './install/copy.mjs';
import { flaggedAmong, refuseFlagged, refuseFlaggedWritten, writtenPaths } from './install/flagged-paths.mjs';
import { installByManifest } from './install/manifest/installer.mjs';
import { offMachine } from './install/manifest/machine.mjs';
import { refuseShippedAgents } from './install/manifest/own-installer.mjs';
import { mustNotBeIgnored, pathsOnDisk } from './install/manifest/paths.mjs';
import { bodyOf, kitCommit, titleOf } from './install/texts.mjs';
import { withShipped } from './kit-tag.mjs';
import { fileTasks, filedLine } from './task-list/append.mjs';
import { SetupError, detailLines, listedAbove, mustGh, namedPaths } from './state.mjs';
import { stopAfterUndo, undone, withHooksOff } from './undo/branch.mjs';
import { copiesOf } from './undo/copies.mjs';
import { ownersBack, ownersMissing, standing, throughLinks } from './undo/git/links.mjs';
import { SETUP_BRANCH, switchTo } from './undo/steps.mjs';
import { kitsIn } from './undo/wrote.mjs';

export { stopAfterUndo } from './undo/branch.mjs';
export { SETUP_BRANCH, undoSteps } from './undo/steps.mjs';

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
  const lock = [LOCK_FILE, lockOfCopy(files, { source, tag, commit })];
  undo.wrote = new Map([...undo.wrote, ...[...files].map(([path, { bytes }]) => [path, bytes]), lock]);
  const { written, running } = copyKit(root, files, lock);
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

/** `undo.wrote` with what was read at each path of `left` after the kit's own installer, unless it is known to be the kit's. */
function withRead(root, undo, left) {
  const isKits = kitsIn(root, undo);
  return new Map([...undo.wrote, ...[...left].filter(([path]) => !isKits(path)).map(([path, content]) => [path, { read: content }])]);
}

/** The call that tells `undo` the bytes the setup gives the task file of `list`: the first tasks after what the kit or main holds there, or, where it held other bytes than both, what may be the owner's; `installed` are the paths of the kit commit. */
function listing(root, undo, { path }, installed) {
  const isKits = kitsIn(root, undo)(path) || (!installed.includes(path) && !differingFromHead(root).has(path));
  return (bytes) => {
    undo.wrote = new Map([...undo.wrote, [path, isKits ? bytes : { read: bytes }]]);
  };
}

/** Installs the kit of `target` on the setup branch, the board number first and the first tasks last; before each of the three, and after the install, it stops at a flagged file one of them writes, `written` the paths known before, with what `undo` holds of the flagged files brought up to now; `undo.wrote` gets what the setup and the install left at each path they wrote, read from the disk only for a kit's own installer. */
async function install(root, raw, target, before, undo, written, say) {
  const stopAtFlagged = (made) => {
    undo.hold();
    refuseFlaggedWritten(root, written, made);
  };
  stopAtFlagged();
  if (target.board !== null) {
    commitBoard(root, raw, target, (files) => {
      undo.wrote = files;
    }, (message) => commitKit(root, target, message));
    stopAtFlagged();
  }
  const done = await installed(root, target, before, undo, say);
  const { paths } = done;
  const left = new Map(paths.map((path) => [path, contentAt(root, path)]));
  if (target.way === 'command') undo.wrote = withRead(root, undo, left);
  stopAtFlagged(paths);
  mustNotBeIgnored(root, paths);
  stage(root, paths);
  stageModes(root, left, done);
  commitKit(root, target, kitCommit(target));
  if (target.list) stopAtFlagged();
  return { ...done, tasks: target.list ? fileTasks(root, target.list, (paths, message) => commitKit(root, target, message, paths), listing(root, undo, target.list, paths)) : null };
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

/** What the record keeps of a kit installed otherwise than by its manifest: its way, and the files it copied or its installer wrote, with the local git settings that installer changed. */
function recordedWay(target, { files, changed, local }) {
  if (target.way === 'copy') return { way: 'copy', files: [...target.files.keys()] };
  if (target.way === 'command') return { way: 'command', run: target.run, files, changed, local };
  return {};
}

/** Switches `root` back to `base` once the kit is committed, never through a link that did not stand as `stood`, by target, tells before the setup ran, and puts back such a link the switch removed; answers the step that failed with the paths it names in short (`listed`), or null. */
export function backToBase(root, base, stood) {
  const owners = standing(root, stood);
  const through = throughLinks(root, base, stood);
  if (through !== null) return { step: through, listed: [] };
  const switched = tryGit(switchTo(base), root);
  if (!switched.ok) return { step: `switch back to ${base}: ${detailLines(switched.stderr)}`, listed: [] };
  const missing = ownersBack(root, owners, stood);
  return missing.length === 0 ? null : { step: ownersMissing(missing, namedPaths(missing)), listed: listedAbove(missing) };
}

async function makeBranch(root, base, raw, target, { state, save }, say) {
  const written = writtenPaths(root, target, target.own);
  refuseFlagged(root, written, 'nothing was written in the project');
  const before = pathsOnDisk(root);
  const undo = {
    fresh: [],
    doubtful: [],
    copies: copiesOf(root),
    wrote: new Map(),
    flagged: holdFlagged(root),
    hold: (index, unread) => {
      undo.flagged = heldSince(root, undo.flagged, undo.wrote, index, unread);
    },
    flagsOn: (gitOk, listed) => clearedFlagsOn(root, undo.flagged, gitOk, listed),
    atRisk: () => flaggedAmong(root, [...undo.flagged.bytes.keys()], written),
  };
  git(['switch', '-q', '-c', SETUP_BRANCH], root);
  let done;
  try {
    done = await install(root, raw, target, before, undo, written, say);
  } catch (error) {
    throw undone(root, base, undo, before, error);
  }
  undo.copies.discard();
  const committed = new SetupError(`The kit is committed on ${SETUP_BRANCH}, and nothing was pushed`);
  const back = backToBase(root, base, before.links);
  if (back !== null) throw new SetupError(stopAfterUndo(committed, false, [back.step], []), back.listed);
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
  else {
    const shipped = target.installs === false && isOwnersKit(target.source) ? withShipped(target) : target;
    try {
      refuseShippedAgents(root, shipped);
      await makeBranch(root, base, raw, shipped, record, say);
    } finally {
      if (shipped !== target) shipped.remove();
    }
  }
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
