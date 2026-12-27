// A project that holds a lock of a kit and files of it on its main, and a tier the owner writes there by hand.

import { git, projectWithOrigin } from '../../support.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CONFIG, configIn } from '../../build/role-tier/support.mjs';
import { LOCK } from '../named-kit/support.mjs';

/** Commits `files`, texts by their paths, to main of `repo` and pushes them. */
export function commitTexts(repo, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-f', '--', ...Object.keys(files)], repo);
  git(['commit', '-q', '-m', 'Change the project'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}

/** A project whose main holds the lock `lock`, none for undefined, and `files`. */
export function projectHolding(lock, files = {}) {
  const { repo } = projectWithOrigin();
  commitTexts(repo, { 'notes.md': '# Notes\n', ...(lock === undefined ? {} : { [LOCK]: `${JSON.stringify({ files: {}, ...lock })}\n` }), ...files });
  return repo;
}

/** Writes `tier` in place of the model of `role` into the configuration on main of `repo`. */
export function writeTier(repo, role, tier) {
  const config = configIn(repo);
  const { model, ...rest } = config.roles[role];
  commitTexts(repo, { [CONFIG]: `${JSON.stringify({ ...config, roles: { ...config.roles, [role]: { ...rest, tier } } }, null, 2)}\n` });
}
