// The move of an attempt out of its copy: the files the team's branch adds or changes, the spec the build kept, and the CLI's transcripts of the copy, into the attempt's folder.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gitBytes, tryGit } from '../../build/git.mjs';
import { changesOn } from '../../compare/files/stack.mjs';
import { transcriptFolder } from '../rebuild/probe.mjs';
import { BRANCH, SPEC_KEPT } from '../rebuild/run.mjs';

export const TEAM = 'team';
export const SESSIONS = 'sessions';
export const TEAM_STATUS = 'team-status.txt';

export const hasBranch = (repo, branch = BRANCH) => tryGit(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], repo).ok;

/** Writes what `branch` adds or changes against `main` into `<out>/team/` and its name-status into `<out>/team-status.txt`; the paths written, or null without the branch. */
export function moveTeam(repo, out, branch = BRANCH) {
  if (!hasBranch(repo, branch)) return null;
  const changes = changesOn(repo, branch);
  const written = [];
  for (const { status, path } of changes) {
    if (status !== 'A' && status !== 'M') continue;
    const file = join(out, TEAM, ...path.split('/'));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, gitBytes(['show', `${branch}:${path}`], repo));
    written.push(path);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, TEAM_STATUS), changes.map(({ status, path }) => `${status}\t${path}\n`).join(''));
  return written;
}

/** The spec the build kept in the copy, written to `<out>/spec.json`; null when the build kept none. */
export function moveSpec(repo, out) {
  const file = join(repo, SPEC_KEPT);
  if (!existsSync(file)) return null;
  let spec;
  try {
    spec = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'spec.json'), `${JSON.stringify(spec, null, 2)}\n`);
  return spec;
}

/** Moves the CLI's transcript folder of each of `cwds` under `home` into `<out>/sessions/` and removes it; the names moved. */
export function moveSessions(cwds, out, home) {
  const moved = [];
  for (const cwd of cwds) {
    const folder = transcriptFolder(cwd, home);
    if (!existsSync(folder)) continue;
    mkdirSync(join(out, SESSIONS), { recursive: true });
    for (const name of readdirSync(folder)) {
      cpSync(join(folder, name), join(out, SESSIONS, name), { recursive: true });
      moved.push(name);
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
  return moved.sort();
}
