// The kits and the profiles of the profile check's tests, and the check run as a child with git kept off the network and a temp folder of its own.

import { CLONE, git, tempFolder } from '../../support.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { namedKitEnvironment } from '../kit-check/named-kit.mjs';
import { KitTree } from '../kit-check/tree.mjs';

const DESCRIBE = join(CLONE, 'setup', 'kit-check', 'describe.mjs');
const SHIPPED = join(CLONE, 'setup', 'kit-check', 'profile', 'autopilot-kit.json');

export const KEYS = ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'];

export const lineOf = (value) => `${JSON.stringify(value)}\n`;

/** A fresh copy of the shipped profile with `changes` over its fields. */
export const shippedProfile = (changes = {}) => ({ ...JSON.parse(readFileSync(SHIPPED, 'utf8')), ...changes });

/** The profile of the fork `kit` at its tag v3: the shipped one, naming no checks in the cloud. */
export function forkProfile(kit) {
  const { capabilities } = shippedProfile();
  return shippedProfile({ source: kit.url, pin: { tag: 'v3' }, capabilities: { ...capabilities, cloudChecks: 'lacks' } });
}

/** The file URL of a bare that does not exist. */
export const noSuchSource = () => pathToFileURL(join(tempFolder('kit-profile-none-'), 'missing.git')).href;

/** A source with no tag and no manifest: its commit A holds loop.sh with the text `script`, or a symlink when `symlink`, and tasks.md with the text `tasks`, each at its path of `paths`; its commit B, the tip of main, has no loop.sh. */
export function loopKit({ symlink = false, script = '#!/bin/sh\n# runs until the stop word\n', tasks = '- [ ] one\n', paths = {} } = {}) {
  const { loop = 'loop.sh', list = 'tasks.md' } = paths;
  const folder = tempFolder('kit-profile-loop-');
  const work = join(folder, 'work');
  const bare = join(folder, 'kit.git');
  git(['init', '-q', '-b', 'main', work], folder);
  const tree = new KitTree(work, folder);
  tree.write(list, tasks);
  if (symlink) tree.symlink(loop, list);
  else tree.write(loop, script);
  const commit = tree.commit();
  tree.remove(loop);
  const tip = tree.git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit-tree', tree.git(['write-tree']).trim(), '-p', commit, '-m', 'drop the loop']).trim();
  git(['update-ref', 'refs/heads/main', tip], work);
  git(['clone', '-q', '--bare', '--no-local', pathToFileURL(work).href, bare], folder);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  return { bare, url: pathToFileURL(bare).href, commit, tip };
}

/** The profile of the loop kit `kit` at its commit A, with `changes` over its fields. */
export const loopProfile = (kit, changes = {}) => ({
  source: kit.url,
  pin: { commit: kit.commit },
  install: { way: 'copy', files: ['loop.sh', 'tasks.md'] },
  capabilities: {
    ...Object.fromEntries(KEYS.map((key) => [key, 'lacks'])),
    start: { commands: [{ run: './loop.sh', held: 'loop.sh' }] },
    tasks: { files: ['tasks.md'], words: { done: '[x]' } },
  },
  beyond: [{ name: 'stop word', sentence: 'The loop ends at the stop word.', run: './loop.sh --stop', held: 'loop.sh' }],
  ...changes,
});

/** Writes `profile`, an object or the text of the file, to a file of its own. */
export function profileFile(profile) {
  const file = join(tempFolder('kit-profile-file-'), 'profile.json');
  writeFileSync(file, typeof profile === 'string' ? profile : JSON.stringify(profile));
  return file;
}

/** Runs the check with `args`, the default kit's address sent to the bare URL `standIn`, or to one that does not exist; answers what it printed and what it left in its temp folder. */
export function runDescribe(args, standIn) {
  const { env, temp } = namedKitEnvironment(process.env, { standIn });
  const run = spawnSync(process.execPath, [DESCRIBE, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, left: readdirSync(temp) };
}

export const describeProfile = (profile) => runDescribe(['--profile', profileFile(profile)]);
