// What a proposal of the team and one of its edit share: the commits by group on a new branch, the kit's form check, the push and the pull request.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gh, git, tryGit } from './git.mjs';

const FORM_CHECK = fileURLToPath(new URL('../.kit/kit/scripts/check-repo-form.mjs', import.meta.url));

/** A proposal that stops with one line for the owner. */
export class Refusal extends Error {}

export const under = (path, prefixes) => prefixes.some((prefix) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix));

function formCheck(root) {
  const result = spawnSync(process.execPath, [FORM_CHECK], { cwd: root, encoding: 'utf8' });
  if (result.status === 0) return 'clean';
  const findings = (result.stdout ?? '').split('\n').find((line) => line.startsWith('FAILED')) ?? 'it did not run';
  return `${findings.trim()} in files the project already had; the first task fixes them or names their exemptions`;
}

function commitGroups(root, paths, groups) {
  const commits = [];
  for (const { paths: prefixes, message } of groups) {
    const files = paths.filter((path) => under(path, prefixes));
    if (files.length === 0) continue;
    git(['add', '--', ...files], root);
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

/** Commits `paths` by `groups` on the new `branch`, pushes it and opens its pull request with the body `bodyOf(form)` gives, and comes back to `base`. */
export function proposeOnBranch(root, { base, branch, paths, groups, title, bodyOf }) {
  git(['switch', '-q', '-c', branch], root);
  const result = { ok: false, branch, commits: [], pushed: false, pr: null, form: null };
  try {
    result.commits = commitGroups(root, paths, groups);
    result.form = formCheck(root);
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
