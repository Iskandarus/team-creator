// The kit of the browse tests and the browse run as a child with git kept off the network and a temp folder of its own.

import { CLONE, git, tempFolder } from '../../support.mjs';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { namedKitEnvironment } from '../kit-check/named-kit.mjs';
import { KitTree } from '../kit-check/tree.mjs';
import { bareSource } from '../support.mjs';

const BROWSE = join(CLONE, 'setup', 'kit-check', 'browse.mjs');
export const TASKS = '- [ ] one\n';

/** A kit tagged v1 holding a readme, an executable script that writes `marker` when run, a task list and a symlink to the readme. */
export function browsedKit(marker) {
  const folder = tempFolder('kit-browse-work-');
  const work = join(folder, 'work');
  git(['init', '-q', '-b', 'main', work], folder);
  const tree = new KitTree(work, folder);
  tree.writeAll(new Map([['README.md', '# kit\n'], ['bin/kit.sh', `#!/bin/sh\nprintf ran > "${marker.replaceAll('\\', '/')}"\n`], ['templates/tasks.md', TASKS]]));
  const [script] = tree.entries('bin/kit.sh');
  tree.indexInfo([`100755 ${script.object}\t${script.path}`]);
  tree.symlink('link', 'README.md');
  const commit = tree.commit();
  return { ...bareSource(work, 'v1'), commit };
}

/** Runs the browse with `args`, git kept off the network, its temp folder a fresh empty one; answers what it printed and what it left there. */
export function runBrowse(args) {
  const { env, temp } = namedKitEnvironment();
  const run = spawnSync(process.execPath, [BROWSE, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, left: readdirSync(temp) };
}

export const answerOf = (run) => JSON.parse(run.stdout);
