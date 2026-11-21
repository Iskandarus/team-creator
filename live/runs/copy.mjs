// The copy an attempt works on: made fresh in its run's starting state under the run's folder of the live root, and put back to that state once the attempt is moved out of it.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { bareCopy, pruneEmptyIn, removeCreatorFiles, removeTeam } from '../rebuild/bare-copy.mjs';
import { unlinkSkill } from '../session.mjs';
import { START } from './table.mjs';

export const COPY = 'copy';

const STRIPS = { [START.noTeam]: removeTeam, [START.ownTeam]: removeCreatorFiles };

const gitIn = (repo) => (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Removes a copy folder of an earlier attempt, unlinking the skill first so nothing it leads to is touched. */
export function removeCopy(folder) {
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder)) if (existsSync(join(folder, name, '.git'))) unlinkSkill(join(folder, name));
  rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
}

/** A fresh copy of `source` at the run's commit in `<root>/<run>/copy/<project>`, in the run's starting state: its path, folder and start commit. */
export function startingCopy(run, { source, root, home = homedir() }) {
  const folder = join(root, run.name, COPY);
  removeCopy(folder);
  const copy = bareCopy({ source, commit: run.commit, root, name: run.repository.split('/')[1], home, folder, strip: STRIPS[run.start] });
  return { ...copy, start: gitIn(copy.repo)(['rev-parse', 'main']) };
}

/** Puts the copy back to its start: `main` alone at `start`, no other ref, no file git does not track, and no autopilot state. */
export function resetCopy(repo, start) {
  const git = gitIn(repo);
  unlinkSkill(repo);
  git(['symbolic-ref', 'HEAD', 'refs/heads/main']);
  git(['update-ref', 'refs/heads/main', start]);
  git(['read-tree', '--reset', '-u', start]);
  for (const ref of git(['for-each-ref', '--format=%(refname)']).split('\n')) if (ref && ref !== 'refs/heads/main') git(['update-ref', '-d', ref]);
  for (const path of git(['ls-files', '--others', '-z']).split('\0').filter(Boolean)) rmSync(join(repo, path), { recursive: true, force: true });
  rmSync(join(repo, '.git', 'autopilot'), { recursive: true, force: true });
  pruneEmptyIn(repo);
}

/** The state an attempt's move must leave: the status, the branches and where `main` points. */
export function copyState(repo) {
  const git = gitIn(repo);
  return { status: git(['status', '--porcelain', '--untracked-files=all']), branches: git(['branch', '--list', '--format=%(refname:short)']), main: git(['rev-parse', 'main']), autopilot: existsSync(join(repo, '.git', 'autopilot')) };
}
