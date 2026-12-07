// The kit's pull request: the board number and the kit at its tag, committed on creator/setup-kit, pushed, and proposed into main.

import { mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CONFIG_FILE } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { runKit } from '../.kit/kit/scripts/autopilot/kit/kit.mjs';
import { LOCK_FILE } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { git, trackedFiles, tryGit } from '../build/git.mjs';
import { hashOf } from '../build/ownership.mjs';
import { withBoard } from '../build/render/config.mjs';
import { TEAM_RECORD, recordText } from '../edit/record.mjs';
import { changesBesideHeld } from './board.mjs';
import { isOwnersKit } from './kit-check/named.mjs';
import { movedKit } from './kit-tag.mjs';
import { SetupError, mustGh } from './state.mjs';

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

/** Refuses an installed lock whose commit is not the one the setup checked, before anything of the kit is staged or committed. */
function mustBeChecked(root, { source, tag, commit }) {
  if (commit === undefined) return;
  const installed = JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).commit;
  if (installed !== commit) throw new SetupError(`${movedKit(source, tag, commit, installed)}; the branch ${SETUP_BRANCH} was removed, and a second run checks the kit again`);
}

/** The paths on disk in the project, tracked or not, a folder git tracks nothing in listed whole as `folder/`. */
const pathsOnDisk = (root) => new Set(git(['ls-files', '-z', '--cached', '--others', '--directory'], root).split('\0').filter(Boolean));

const listedAs = (out, label) => out.filter((line) => line.startsWith(`${label} `)).map((line) => line.slice(label.length + 1));

const underListedFolder = (before, path) => path.split('/').slice(0, -1).some((_, index, parts) => before.has(`${parts.slice(0, index + 1).join('/')}/`));

/** The paths the pinned installer wrote that were not on disk `before` it ran, out of the lock, the seeds it lists and the kit files of the lock. */
function installedPaths(root, out, before) {
  if (out[0]?.startsWith('already at ')) return [];
  const files = Object.keys(JSON.parse(readFileSync(join(root, LOCK_FILE), 'utf8')).files);
  const everyKitFileWritten = Number(out[0]?.match(/^installed \S+: (\d+) kit files written/)?.[1]) === files.length;
  const fresh = (path) => !before.has(path) && (everyKitFileWritten || !underListedFolder(before, path));
  return [LOCK_FILE, ...listedAs(out, 'seeded'), ...files].filter(fresh);
}

/** Removes `path` and then each parent folder it leaves empty, up to `root`; a parent that cannot be read or removed stays. */
function removeWithEmptyParents(root, path) {
  rmSync(join(root, path), { force: true });
  try {
    for (let folder = dirname(path); folder !== '.'; folder = dirname(folder)) {
      if (readdirSync(join(root, folder)).length > 0) return;
      rmdirSync(join(root, folder));
    }
  } catch {}
}

/** Puts the project back on `base` as the setup branch found it, each step tried whatever the others did: the index and the tracked files back to HEAD, each path in `written` removed, the branch switched off and deleted; answers the steps that failed. */
function undoBranch(root, base, written) {
  const failed = [];
  const step = (args, what) => {
    if (!tryGit(args, root).ok) failed.push(what);
  };
  step(['restore', '-q', '--staged', '--', '.'], 'unstage the kit');
  step(['restore', '-q', '--worktree', '--', '.'], 'put back the tracked files');
  for (const path of written) {
    try {
      removeWithEmptyParents(root, path);
    } catch {
      failed.push(`remove ${path}`);
    }
  }
  step(['switch', '-q', base], `switch back to ${base}`);
  step(['branch', '-q', '-D', SETUP_BRANCH], `delete the branch ${SETUP_BRANCH}`);
  return failed;
}

function install(root, raw, { source, tag, commit, board }, before, written) {
  const config = `${JSON.stringify(withBoard(raw, board.number), null, 2)}\n`;
  const recorded = recordConfig(root, config);
  writeFileSync(join(root, CONFIG_FILE), config);
  git(['add', '--', CONFIG_FILE, ...(recorded ? [TEAM_RECORD] : [])], root);
  if (!tryGit(['diff', '--cached', '--quiet'], root).ok) git(['commit', '-q', '-m', boardCommit(board)], root);
  const { code, out, err } = runKit(['install', '--from', source, '--ref', tag], root);
  if (code !== 0) throw new SetupError(err.join(' '));
  written.push(...installedPaths(root, out, before));
  mustBeChecked(root, { source, tag, commit });
  git(['add', '--', ...changesBesideHeld(root)], root);
  git(['commit', '-q', '-m', kitCommit(tag)], root);
  return out[0];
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

function makeBranch(root, base, raw, target, { state, save }, say) {
  const before = pathsOnDisk(root);
  const written = [];
  git(['switch', '-q', '-c', SETUP_BRANCH], root);
  let summary;
  try {
    summary = install(root, raw, target, before, written);
  } catch (error) {
    const failed = undoBranch(root, base, written);
    if (failed.length > 0) error.message = `${error.message}; the setup could not ${failed.join(', ')}`;
    throw error;
  }
  git(['switch', '-q', base], root);
  state.kit = { tag: target.tag, source: target.source, commit: target.commit, summary, pushed: false, pr: null };
  save();
  say(summary);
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
  const exists = tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${SETUP_BRANCH}`], root).ok;
  if (exists && !state.kit) throw new SetupError(`The branch ${SETUP_BRANCH} already exists and this setup did not make it; delete it or merge its pull request first.`);
  if (!exists) makeBranch(root, base, raw, target, record, say);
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
