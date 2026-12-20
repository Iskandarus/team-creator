// An edit built, proposed and merged: the files it changed and its pull request.

import { changedOn } from '../../build/described-kit/support.mjs';
import { EDIT_BRANCH, buildAndPropose, git } from '../support.mjs';
import assert from 'node:assert/strict';

/** The paths the proposed edit to `spec` changes against main, and the text of its pull request. */
export function edited(repo, spec) {
  const { built, proposed, pulls } = buildAndPropose(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { changed: changedOn(repo, EDIT_BRANCH), body: pulls()[0].body };
}

export function mergeEdit(repo) {
  git(['merge', '-q', '--ff-only', EDIT_BRANCH], repo);
  git(['branch', '-q', '-D', EDIT_BRANCH], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}
