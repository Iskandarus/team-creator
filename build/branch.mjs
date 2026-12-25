// What a proposal of the team and one of its edit share: the commits by group on a new branch, the kit's form check, the push and the pull request.

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formCheck } from './form/check.mjs';
import { gh, git, trackedFiles, tryGit } from './git.mjs';
import { holdsSomething } from './ownership.mjs';

/** A proposal that stops with one line for the owner. */
export class Refusal extends Error {}

export const under = (path, prefixes) => prefixes.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix));

/** Stages `files`: the ones git tracks whatever its ignore rules say, the others only when git ignores none of them. */
function stage(root, files) {
  const index = new Set(trackedFiles(root));
  const tracked = files.filter((path) => index.has(path));
  const added = files.filter((path) => !index.has(path) && holdsSomething(root, path));
  if (tracked.length > 0) git(['add', '-u', '--', ...tracked], root);
  if (added.length > 0) git(['add', '--', ...added], root);
}

function commitGroups(root, paths, groups) {
  const commits = [];
  for (const { paths: prefixes, message } of groups) {
    const files = paths.filter((path) => under(path, prefixes));
    if (files.length === 0) continue;
    stage(root, files);
    if (tryGit(['diff', '--cached', '--quiet'], root).ok) continue;
    git(['commit', '-q', '-m', message], root);
    commits.push(git(['rev-parse', '--short', 'HEAD'], root));
  }
  return commits;
}

function openPullRequest(root, { base, branch, title, body }) {
  const folder = mkdtempSync(join(tmpdir(), 'creator-pr-'));
  try {
    const file = join(folder, 'body.md');
    writeFileSync(file, body);
    const created = gh(['pr', 'create', '--base', base, '--head', branch, '--title', title, '--body-file', file], root);
    if (!created.ok) throw new Refusal(`gh pr create failed: ${created.stderr.split('\n').slice(-2).join(' ') || 'no reason given'}`);
    return created.stdout.split('\n').pop();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Refuses when one of `paths` is in none of `groups`, which would leave it out of the proposal. */
function refuseLeftOut(paths, groups) {
  const left = paths.filter((path) => !groups.some(({ paths: prefixes }) => under(path, prefixes)));
  if (left.length > 0) throw new Refusal(`Files of the team that belong to no commit: ${left.join(', ')}. Nothing was committed.`);
}

/** Commits `paths` by `groups` on the new `branch`, pushes it and opens its pull request with the body `bodyOf(form)` gives, and comes back to `base`; `profile` is the kit of the team, the default one for none, and `leaveOut` the fields of the configuration the form check is not shown. */
export function proposeOnBranch(root, { base, branch, paths, groups, title, bodyOf, profile, leaveOut = [] }) {
  refuseLeftOut(paths, groups);
  git(['switch', '-q', '-c', branch], root);
  const result = { ok: false, branch, commits: [], pushed: false, pr: null, form: null };
  try {
    result.commits = commitGroups(root, paths, groups);
    result.form = formCheck(root, profile, leaveOut);
    if (!tryGit(['remote', 'get-url', 'origin'], root).ok) return { ...result, reason: `The project has no remote origin: the branch ${branch} holds the team, and the owner pushes it and opens the pull request.` };
    const pushed = tryGit(['push', '-q', '-u', 'origin', branch], root);
    if (!pushed.ok) return { ...result, reason: `git push failed: ${pushed.stderr.split('\n').slice(-2).join(' ')}` };
    result.pushed = true;
    result.pr = openPullRequest(root, { base, branch, title, body: bodyOf(result.form) });
    return { ...result, ok: true };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ...result, reason: error.message };
  } finally {
    git(['switch', '-q', base], root);
  }
}

/** Refuses unless the project is on `base`. */
export function mustBeOn(root, base) {
  const branch = git(['branch', '--show-current'], root);
  if (branch !== base) throw new Refusal(`The project is on ${branch || 'a detached HEAD'}, not ${base}; switch it back to ${base} first.`);
}
