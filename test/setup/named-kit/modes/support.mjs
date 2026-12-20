// The git hooks of a kit in the setup's tests: a stand-in of the owner's kit with its hooks at a mode, a project whose git takes no mode from the disk, and the modes a commit holds.

import { git, specOf } from '../../../support.mjs';
import { mergedOn } from '../../copied-kit/support.mjs';
import { PINNED_TAG, fakeKit } from '../../kit-check/support.mjs';
import { namedSetup } from '../support.mjs';

export const COMMIT_MSG = '.githooks/commit-msg';
export const PRE_PUSH = '.githooks/pre-push';
export const PRE_COMMIT = '.githooks/pre-commit';
export const HOOKS = [COMMIT_MSG, PRE_PUSH];
export const HOOK_TEXT = '#!/bin/sh\nexit 0\n';

/** The files of a hooks folder git never runs, by path to text. */
export const NO_HOOKS = { '.githooks/README.md': '# Hooks\n', '.githooks/pre-commit.sample': HOOK_TEXT };

/** Gives the files `paths` of the tree of a fake kit the mode `mode`. */
export const giveMode = (tree, mode, paths) => tree.indexInfo(paths.flatMap((path) => tree.entries(`kit/${path}`)).map(({ object, path }) => `${mode} ${object}\t${path}`));

/** A stand-in of the owner's kit at the tag the creator reads, its two hooks at `mode`. */
export const ownersKit = (mode = '100755') => fakeKit(PINNED_TAG, { change: (tree) => giveMode(tree, mode, HOOKS) });

/** `project` with core.fileMode set to `value`, which git sets to false on Windows. */
export function withFileMode(project, value = 'false') {
  git(['config', 'core.fileMode', value], project.repo);
  return project;
}

/** The go-cli team merged on the owner's kit at `source`. */
export const ownersProject = (source) => withFileMode(mergedOn(specOf('go-cli'), source.url));

export const ownersSetup = (source) => namedSetup({ standIn: source.url });

/** The mode of each file of the commit `ref` in the repository or bare at `cwd`, by its path. */
export const modesAt = (cwd, ref) => new Map(git(['ls-tree', '-r', '-z', ref], cwd).split('\0').filter(Boolean).map((line) => [line.slice(line.indexOf('\t') + 1), line.split(' ')[0]]));

/** The paths of the commit `ref` in `cwd` at mode 100755, sorted. */
export const runningAt = (cwd, ref) => [...modesAt(cwd, ref)].filter(([, mode]) => mode === '100755').map(([path]) => path).sort();
