// The answer of the propose step to an edit that commits nothing, the owner's merge of an edit, and a commit of the project on its main.

import { EDIT_BRANCH, branches, buildAndPropose, git } from '../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildOn, proposeOn } from '../../build/described-kit/support.mjs';

export const FIRST_LINE = 'The creator changes no file of the team on main, so there is nothing to propose. What it left out:';
export const TODAYS = 'The team on main is already what the creator would write: there is nothing to propose.';
export const CARRY = 'What the creator would change in a file the project kept is listed above; the owner carries over by hand what they want of it, in a change of their own.';
export const EDITED = 'Files the project edited, kept as they are';
export const OTHER_BYTES = 'its bytes on main are not what the creator wrote';

/** Commits `text` at the tracked `path` and nothing else. */
export function commitText(repo, path, text, message) {
  writeFileSync(join(repo, path), text);
  git(['commit', '-q', '-m', message, '--', path], repo);
}

/** Merges the proposed edit into main as the owner does. */
export function mergeEdit(repo) {
  git(['merge', '-q', '--ff-only', EDIT_BRANCH], repo);
  git(['branch', '-q', '-D', EDIT_BRANCH], repo);
}

/** Builds and proposes `spec` on a described kit, with git kept off the network. */
export function onDescribedKit(repo, spec) {
  const built = buildOn(repo, spec);
  const proposed = proposeOn(repo);
  return { built, proposed, pulls: () => proposed.pulls, calls: () => [] };
}

/** Builds and proposes the edit `spec` and merges it. */
export function mergedEdit(repo, spec, steps = buildAndPropose) {
  const { built, proposed } = steps(repo, spec);
  assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
  mergeEdit(repo);
}

/** Builds and proposes `spec` where nothing is to be committed, and answers what the propose step printed and its message. */
export function nothingProposed(repo, spec, steps = buildAndPropose) {
  const main = git(['rev-parse', 'main'], repo);
  const { built, proposed, pulls, calls } = steps(repo, spec);
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual([proposed.status, proposed.stderr], [0, '']);
  assert.deepEqual([branches(repo), git(['rev-parse', 'main'], repo), git(['status', '--porcelain'], repo)], [['main'], main, '']);
  assert.deepEqual(pulls(), []);
  assert.deepEqual(calls().filter((call) => call.startsWith('pr ')), []);
  const { message, ...answer } = JSON.parse(proposed.stdout.split('\n')[0]);
  assert.deepEqual(answer, { ok: true, nothingToPropose: true });
  assert.equal(proposed.stdout, `${JSON.stringify({ ...answer, message })}\n${message}\n`);
  return { message, stdout: proposed.stdout };
}

/** The lines of the section `### heading` of `message` before its diffs, without the empty ones. */
export function listedUnder(message, heading) {
  const [, rest = ''] = message.split(`\n### ${heading}\n`);
  const lines = rest.split('\n');
  const end = lines.findIndex((line) => line.startsWith('### ') || line.startsWith('What the creator would change'));
  return lines.slice(0, end === -1 ? undefined : end).filter(Boolean);
}
