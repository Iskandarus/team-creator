// The files an owner's clone marks for git to take as unchanged, as a setup must leave them, the line of the stop at those the setup writes, and a team on the copied kit whose running file main tracks as one that does not run.

import { git } from '../../support.mjs';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { RUNS, TEXTS, TO, intoKit, intoSpec } from '../copied-into/support.mjs';

export const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
export const LOOP = `${TO}loop.sh`;
export const CHECK = `${TO}check.sh`;
export const TASKS = `${TO}tasks.md`;
export const NOTES = 'docs/notes.md';
export const HOOK = '.githooks/commit-msg';
export const CONFIG = 'autopilot.config.json';
export const RECORD = '.claude/autopilot-team.lock.json';
export const BUG = '.github/ISSUE_TEMPLATE/bug.md';

/** The last line of a setup that stops before any write at the flagged files `paths`, as the line names them. */
export const LINE = (paths, nothing = 'nothing was written') => `the setup writes ${paths}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged), and ${nothing}; the owner sets bytes of their own there aside, clears the flag with git update-index --no-skip-worktree <path> or git update-index --no-assume-unchanged <path>, and runs the setup again`;

/** The index of `repo` with every flag, and the bytes and the mode on disk of `paths`, null for one that is not there. */
export const flaggedState = (repo, paths) => ({
  index: git(['ls-files', '-s', '-v'], repo).split('\n'),
  files: paths.map((path) => [path, ...(existsSync(join(repo, path)) ? [readFileSync(join(repo, path), 'utf8'), lstatSync(join(repo, path)).mode] : [null])]),
});

/** Marks the tracked `path` of `repo` with `flag` of git update-index and then gives it on disk the text `text` makes of the one there. */
export function flag(repo, path, mark, text = (had) => had) {
  git(['update-index', mark, '--', path], repo);
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text(readFileSync(join(repo, path), 'utf8')));
}

/** The branches of `repo`, each with its commit. */
export const branchesOf = (repo) => git(['branch', '--format=%(refname:short) %(objectname)'], repo);

/** The branch HEAD of `repo` names. */
export const headOf = (repo) => git(['symbolic-ref', '--short', 'HEAD'], repo);

/** `project` with `files`, by path to text, committed and pushed, and main as it is then. */
export function holding(project, files) {
  commitFiles(project.repo, files, 'Add the files of the project');
  return { ...project, main: git(['rev-parse', 'main'], project.repo) };
}

/** The merged team on the copied kit, its project holding `files` by path to text and, unless they name it, a copy of the kit's loop. */
export const copiedProject = (files = {}) => holding(mergedTeam(intoSpec(intoKit())), { [LOOP]: TEXTS[RUNS], ...files });
