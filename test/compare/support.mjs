// The reference fixture and the teams the scorer's cases score: rendered by the build on a branch of a temp repository, and the scorer run as a child process.

import { emptyRepo, git, runBuild, runPropose, specOf, tempFolder } from '../support.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BRANCH = 'creator/build-team';
const SCORE = fileURLToPath(new URL('../../compare/score.mjs', import.meta.url));
const RECORDED = fileURLToPath(new URL('../../runs/tgrm-rebuild-client/reference.json', import.meta.url));

/** The recorded reference with the roles and testers of the cases: flutter and supabase, qa-desktop and qa-mobile. */
export function referenceFixture(change = (reference) => reference) {
  const reference = JSON.parse(readFileSync(RECORDED, 'utf8'));
  reference.roles.authors = { flutter: { folders: ['app/', 'office/'], review: 'reviewer' }, supabase: { folders: ['supabase/'], review: 'reviewer' } };
  reference.roles.testers = { 'qa-desktop': 'desktop', 'qa-mobile': 'mobile' };
  const file = join(tempFolder('reference-'), 'reference.json');
  writeFileSync(file, JSON.stringify(change(reference), null, 2));
  return file;
}

/** The worked example's spec with an `app` role on `folders`, `supabase`, the desktop tester alone and no device check. */
export function caseSpec(folders = ['app/', 'office/']) {
  const spec = specOf('worked-example');
  const { flutter, supabase } = spec.roles;
  spec.roles = { app: { ...flutter, folders, description: `Works in ${folders.join(' and ')} on the Flutter code` }, supabase };
  spec.testers = { 'qa-desktop': spec.testers['qa-desktop'] };
  spec.deviceCheck = { kind: 'none' };
  return spec;
}

/** A temp repository whose `creator/build-team` holds the team the build renders from `spec`. */
export function renderedTeam(spec) {
  const repo = emptyRepo();
  const built = runBuild(spec, repo);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stdout}${built.stderr}`);
  runPropose(repo, process.env);
  git(['rev-parse', '--verify', BRANCH], repo);
  return repo;
}

/** Commits `text` at `path` on the team's branch and comes back to main. */
export function editOnBranch(repo, path, change) {
  git(['switch', '-q', BRANCH], repo);
  const file = join(repo, path);
  writeFileSync(file, change(readFileSync(file, 'utf8')));
  git(['commit', '-q', '-am', `Edit ${path}`], repo);
  git(['switch', '-q', 'main'], repo);
}

export function checklistFile(accepted) {
  const file = join(tempFolder('checklist-'), 'checklist.json');
  writeFileSync(file, JSON.stringify({ accepted }));
  return file;
}

export const runScore = (args) => spawnSync(process.execPath, [SCORE, ...args], { encoding: 'utf8' });

export const scoreArgs = (reference, repo, more = []) => ['--reference', reference, '--team', repo, '--branch', BRANCH, ...more];

/** The printed lines as `{ id, verdict, line, reference, team, evidence, note }`. */
export function linesOf(stdout) {
  const lines = [];
  for (const text of stdout.split('\n')) {
    const head = /^(L\d\d) (\w+) - (.+)$/.exec(text);
    if (head) lines.push({ id: head[1], verdict: head[2], line: head[3], note: '' });
    const field = /^ {2}(reference|team|evidence|note): (.*)$/.exec(text);
    if (field && lines.length > 0) lines.at(-1)[field[1]] = field[2];
  }
  return lines;
}

export const unresolvedIn = (stdout) => /^unresolved: (.*)$/m.exec(stdout)?.[1];
