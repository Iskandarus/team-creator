// The files an owner's clone marks for git to take as unchanged, as a setup must leave them, and a team on the copied kit whose running file main tracks as one that does not run.

import { git } from '../../support.mjs';
import { existsSync, lstatSync, readFileSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { RUNS, TEXTS, TO, intoKit, intoSpec } from '../copied-into/support.mjs';
import { BRANCH } from '../named-kit/support.mjs';

export const REMOVED = '; the branch creator/setup-kit was removed, and a second run installs the kit again';
export const LOOP = `${TO}loop.sh`;
export const TASKS = `${TO}tasks.md`;
const LONG_AGO = new Date('2020-01-01T00:00:00Z');

/** The index of `repo` with every flag, and the bytes and the mode on disk of `paths`, null for one that is not there. */
export const flaggedState = (repo, paths) => ({
  index: git(['ls-files', '-s', '-v'], repo).split('\n'),
  files: paths.map((path) => [path, ...(existsSync(join(repo, path)) ? [readFileSync(join(repo, path), 'utf8'), lstatSync(join(repo, path)).mode] : [null])]),
});

/** The branches of `repo`, each with its commit. */
export const branchesOf = (repo) => git(['branch', '--format=%(refname:short) %(objectname)'], repo);

/** The branch HEAD of `repo` names. */
export const headOf = (repo) => git(['symbolic-ref', '--short', 'HEAD'], repo);

/** The mode the setup branch of `repo` holds the loop at. */
export const loopModeOnBranch = (repo) => git(['ls-tree', `refs/heads/${BRANCH}`, '--', LOOP], repo).split(' ')[0];

/** The merged team on the copied kit, its project holding `files` by path to text and, unless they name it, a copy of the kit's loop, which git last saw long ago. */
export function loopProject(files = {}) {
  const { repo } = mergedTeam(intoSpec(intoKit()));
  commitFiles(repo, { [LOOP]: TEXTS[RUNS], ...files }, 'Add the files of the project');
  utimesSync(join(repo, LOOP), LONG_AGO, LONG_AGO);
  git(['update-index', '--refresh'], repo);
  return repo;
}
