// The kit's pull request: the board number and the kit at its tag, committed on creator/setup-kit, pushed, and proposed into main.

import { mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { runKit } from '../.kit/kit/scripts/autopilot/kit/kit.mjs';
import { LOCK_FILE } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { git, ignoredNames, trackedFiles, tryGit } from '../build/git.mjs';
import { hashOf } from '../build/ownership.mjs';
import { withBoard } from '../build/render/config.mjs';
import { TEAM_RECORD, recordText } from '../edit/record.mjs';
import { isOwnersKit } from './kit-check/named.mjs';
import { fromSnapshot, movedKit } from './kit-tag.mjs';
import { SetupError, detailLines, mustGh } from './state.mjs';

export const SETUP_BRANCH = 'creator/setup-kit';
const TITLE = 'Install the autopilot kit and point it at the board';

const BOARD_ORIGIN = {
  created: "The setup created the GitHub Project of the team and linked it to the\nrepository; the kit's steps find it by this number.",
  existing: "The board the team's configuration names was the project's already\nand is linked to the repository; the kit's steps find it by this\nnumber.",
};
const BOARD_WHY = {
  created: 'The board number points them at the board the setup created and linked to this repository.',
  existing: "The board number points them at the project's own board, which the team's configuration names and which is linked to this repository.",
};
const originOf = (board) => (board.existing ? 'existing' : 'created');
const boardCommit = (board) => `Point the autopilot at the board, project ${board.number}\n\n${BOARD_ORIGIN[originOf(board)]} The creator's\nrecord holds the new hash of the configuration, so an edit of the\nteam does not take it for the project's.`;
const kitCommit = (tag) => `Install the autopilot kit at ${tag} with its lock\n\nThe kit's scripts, form check, hooks and skills; the lock holds the\nsource, the commit and the hash of every kit file, so an update\nrefuses a kit file edited in the project.`;

function body({ tag, source, commit, board, summary, guide, registration }) {
  return [
    '## What changed',
    '',
    `The autopilot kit at \`${tag}\` from \`${source}\` with its lock \`${LOCK_FILE}\`, and the number of the project's board, ${board.number}, in \`${CONFIG_FILE}\`. The kit's own line: \`${summary}\`. The team's files and the templates the project already had are kept as they are.`,
    '',
    '## Why',
    '',
    `The team runs on the kit: its steps, its form check, its hooks and its skills. ${BOARD_WHY[originOf(board)]}`,
    '',
    '## How verified',
    '',
    ...(isOwnersKit(source) || commit === undefined ? [] : [`- The creator's static check passed on the kit at \`${commit}\` before any of its code ran, and the lock holds that commit.`]),
    `- The kit's own loader at \`${tag}\` loaded \`${CONFIG_FILE}\` before the setup wrote anything.`,
    `- \`node scripts/autopilot/kit/kit.mjs update --ref ${tag}\` answers \`already at ${tag}\` once every kit file matches its hash in the lock.`,
    '',
    '## Next',
    '',
    '- The owner merges this pull request.',
    ...guide.map((line) => `- ${line}`),
    ...(registration.length === 0 ? [] : ['', '### Registering the project in the autopilot service', '', ...registration]),
    '',
  ].join('\n');
}

/** Puts the hash of the configuration into the creator's record when the record lists it, and answers whether it did. */
function recordConfig(root, text) {
  if (!trackedFiles(root).includes(TEAM_RECORD)) return false;
  let record;
  try {
    record = JSON.parse(readFileSync(join(root, TEAM_RECORD), 'utf8'));
  } catch {
    throw new SetupError(`${TEAM_RECORD} is not valid JSON; the owner fixes it on main, and runs the setup again.`);
  }
  if (typeof record?.files?.[CONFIG_FILE] !== 'string') return false;
  writeFileSync(join(root, TEAM_RECORD), recordText({ ...record, files: { ...record.files, [CONFIG_FILE]: hashOf(Buffer.from(text, 'utf8')) } }));
  return true;
}

/** A stop at an installed lock whose commit is not the checked one. */
class MovedKit extends SetupError {}

/** Refuses an installed lock whose commit is not the one the setup checked, before anything of the kit is staged or committed. */
function mustBeChecked(root, { source, tag, commit }) {
  if (commit === undefined) return;
  const installed = JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).commit;
  if (installed !== commit) throw new MovedKit(movedKit(source, tag, commit, installed));
}

/** `path` folded past what any file system folds, so that a file system that ignores case or normalizes Unicode never tells apart two names whose folds differ. */
const fold = (path) => path.normalize('NFC').toUpperCase().toLowerCase().normalize('NFC');

const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

/** Whether `path` names one file on every file system: plain ASCII, with no segment Windows takes for another name (a trailing dot or space, a short name with `~`, a stream after `:`, a backslash, a device). */
const plainPath = (path) => /^[ -~]*$/.test(path) && path.split('/').every((segment) => !/[. ]$|[~:\\]/.test(segment) && !DEVICE.test(segment));

const parentsOf = (path) => path.split('/').slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join('/'));

/** The paths on disk in the project as git lists them, tracked or not (a folder it tracks nothing in as `folder/`, a gitlink as `folder`): `exact` as listed, `folded` case-folded without the trailing slash, and `present`, those and every folder they lie in, case-folded. */
function pathsOnDisk(root) {
  const exact = new Set(git(['ls-files', '-z', '--cached', '--others', '--directory'], root).split('\0').filter(Boolean));
  const folded = new Set([...exact].map((path) => fold(path.replace(/\/$/, ''))));
  return { exact, folded, present: new Set([...folded, ...[...folded].flatMap(parentsOf)]) };
}

const listedAs = (out, label) => out.filter((line) => line.startsWith(`${label} `)).map((line) => line.slice(label.length + 1));

/** Whether `path` lies under a path git listed `before` as a whole: a folder it tracks nothing in, or a gitlink. */
const underListedPath = (before, path) => parentsOf(fold(path)).some((parent) => before.folded.has(parent));

/** The paths the pinned installer may have written, out of the lock, the seeds it lists and the kit files of the lock: `fresh`, surely not on disk `before` it ran, and `doubtful`, kept since git listed them, or a path they lie under, differently, or since their name is not plain (see plainPath), which file systems take in ways of their own. */
function installedPaths(root, out, before) {
  if (out[0]?.startsWith('already at ')) return { fresh: [], doubtful: [] };
  const files = Object.keys(JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).files);
  const everyKitFileWritten = Number(out[0]?.match(/^installed \S+: (\d+) kit files written/)?.[1]) === files.length;
  const candidates = [...new Set([LOCK_FILE, ...listedAs(out, 'seeded'), ...files])].filter((path) => !before.exact.has(path));
  const doubt = (path) => !plainPath(path) || before.folded.has(fold(path)) || (!everyKitFileWritten && underListedPath(before, path));
  return { fresh: candidates.filter((path) => !doubt(path)), doubtful: candidates.filter(doubt) };
}

/** Removes `path` and then each parent folder it leaves empty, up to `root` or a folder that was on disk `before`; a parent that cannot be read or removed stays. */
function removeWithEmptyParents(root, path, before) {
  rmSync(join(root, path), { force: true });
  try {
    for (let folder = dirname(path); folder !== '.' && plainPath(folder) && !before.present.has(fold(folder)); folder = dirname(folder)) {
      if (readdirSync(join(root, folder)).length > 0) return;
      rmdirSync(join(root, folder));
    }
  } catch {}
}

/** Puts the project back on `base` as the setup branch found it, each step tried whatever the others did and every git call with hooks off: the index and the tracked files back to HEAD, each path in `written` removed, the branch switched off and deleted; answers the steps that failed and whether the branch is gone. */
function undoBranch(root, base, written, before) {
  const noHooks = mkdtempSync(join(tmpdir(), 'creator-no-hooks-'));
  try {
    return undoSteps(root, base, written, before, (args) => tryGit(['-c', `core.hooksPath=${noHooks}`, ...args], root).ok);
  } finally {
    rmSync(noHooks, { recursive: true, force: true });
  }
}

function undoSteps(root, base, written, before, gitOk) {
  const failed = [];
  const step = (args, what) => {
    if (!gitOk(args)) failed.push(what);
  };
  step(['restore', '-q', '--staged', '--', '.'], 'unstage the kit');
  step(['restore', '-q', '--worktree', '--', '.'], 'put back the tracked files');
  for (const path of written) {
    try {
      removeWithEmptyParents(root, path, before);
    } catch {
      failed.push(`remove ${path}`);
    }
  }
  step(['switch', '-q', base], `switch back to ${base}`);
  step(['branch', '-q', '-D', SETUP_BRANCH], `delete the branch ${SETUP_BRANCH}`);
  return { failed, branchRemoved: !gitOk(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`]) };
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

/** Refuses kit paths the project's ignore rules ignore, before git add, which refuses them. */
function mustNotBeIgnored(root, paths) {
  const ignored = ignoredNames(root, paths);
  if (ignored.length > 0) throw new SetupError(`The kit ships files this project's ignore rules ignore: ${ignored.join(', ')}; nothing of the kit was committed, and the owner stops ignoring them on main and runs the setup again`);
}

/** Stages exactly `paths`, each taken as a name and never as a pattern. */
function stage(root, paths) {
  const added = tryGit(['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'], root, paths.join('\0'));
  if (!added.ok) throw new Error(`git add failed: ${added.stderr.split('\n').slice(-3).join(' ')}`);
}

function install(root, raw, { source, tag, commit, snapshot, board }, before, undo) {
  const config = `${JSON.stringify(withBoard(raw, board.number), null, 2)}\n`;
  const recorded = recordConfig(root, config);
  writeFileSync(join(root, CONFIG_FILE), config);
  git(['add', '--', CONFIG_FILE, ...(recorded ? [TEAM_RECORD] : [])], root);
  if (!tryGit(['diff', '--cached', '--quiet'], root).ok) git(['commit', '-q', '-m', boardCommit(board)], root);
  const { code, out, err } = runInstaller(root, source, tag, snapshot);
  if (code !== 0) throw new SetupError(err.join(' '));
  Object.assign(undo, installedPaths(root, out, before));
  mustBeChecked(root, { source, tag, commit });
  const paths = kitPaths(root, out);
  mustNotBeIgnored(root, paths);
  stage(root, paths);
  git(['commit', '-q', '-m', kitCommit(tag)], root);
  return out;
}

function openPullRequest(root, base, text) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-setup-pr-'));
  try {
    const file = join(folder, 'body.md');
    writeFileSync(file, text);
    return mustGh(['pr', 'create', '--base', base, '--head', SETUP_BRANCH, '--title', TITLE, '--body-file', file], root).split('\n').pop().trim();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** What a second run does after the undo of an install stopped by `error`, the setup branch removed. */
const secondRun = (error) => (error instanceof MovedKit ? 'checks the kit again' : 'installs the kit again');

/** The stop of `error` with what the undo left: whether the branch went, the steps that failed and the paths it kept in doubt. */
function stopAfterUndo(error, branchRemoved, failed, doubtful) {
  const notes = [branchRemoved ? `the branch ${SETUP_BRANCH} was removed, and a second run ${secondRun(error)}` : `the branch ${SETUP_BRANCH} is kept, and a second run stops at it until the owner deletes it`];
  if (failed.length > 0) notes.push(`the setup could not ${failed.join(', ')}`);
  if (doubtful.length > 0) notes.push(`the setup kept ${doubtful.join(', ')}, which may have been on disk before it ran, and the owner removes those of them the kit wrote before a second run`);
  return [error instanceof SetupError ? error.message : `The setup stopped: ${detailLines(error.message)}`, ...notes].join('; ');
}

function makeBranch(root, base, raw, target, { state, save }, say) {
  const before = pathsOnDisk(root);
  const undo = { fresh: [], doubtful: [] };
  git(['switch', '-q', '-c', SETUP_BRANCH], root);
  let out;
  try {
    out = install(root, raw, target, before, undo);
  } catch (error) {
    const { failed, branchRemoved } = undoBranch(root, base, undo.fresh, before);
    throw new SetupError(stopAfterUndo(error, branchRemoved, failed, undo.doubtful));
  }
  git(['switch', '-q', base], root);
  state.kit = { tag: target.tag, source: target.source, commit: target.commit, summary: out[0], pushed: false, pr: null };
  save();
  for (const line of out) say(line);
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
  const recorded = `${source} at ${tag}${commit == null ? '' : `, commit ${commit}`}`;
  throw new SetupError(`The branch ${SETUP_BRANCH} does not hold the kit this setup recorded (${recorded}): nothing was pushed; the owner deletes the branch with git branch -D ${SETUP_BRANCH}, and runs the setup again`);
}

/** Commits the board number and the kit on creator/setup-kit, pushes it and opens its pull request, unless the record or main already holds them. */
export function proposeKit({ root, base, raw, target, record, guide, registration = [], say }) {
  if (trackedFiles(root).includes(LOCK_FILE)) {
    say(`The kit is on ${base} already: ${LOCK_FILE} is committed there.`);
    return;
  }
  const { state, save } = record;
  if (state.kit?.pr) {
    say(`The kit's pull request is open: ${state.kit.pr}`);
    return;
  }
  const exists = setupBranchExists(root);
  if (exists && !state.kit) throw new SetupError(`The branch ${SETUP_BRANCH} already exists and this setup did not make it; delete it or merge its pull request first.`);
  if (exists) mustHoldRecordedKit(root, state.kit);
  else makeBranch(root, base, raw, target, record, say);
  if (!tryGit(['remote', 'get-url', 'origin'], root).ok) {
    say(`The project has no remote origin: the branch ${SETUP_BRANCH} holds the kit, and the owner pushes it and opens the pull request.`);
    return;
  }
  const pushed = tryGit(['push', '-q', '-u', 'origin', `${SETUP_BRANCH}:${SETUP_BRANCH}`], root);
  if (!pushed.ok) throw new SetupError(`git push of ${SETUP_BRANCH} failed: ${pushed.stderr.split('\n').slice(-2).join(' ')}; the branch is kept, and a second run pushes it again.`);
  state.kit.pushed = true;
  save();
  state.kit.pr = openPullRequest(root, base, body({ ...state.kit, board: target.board, guide, registration }));
  save();
  say(`Opened the kit's pull request: ${state.kit.pr}`);
}
