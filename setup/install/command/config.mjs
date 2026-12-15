// The local configuration of a project as git reads it, the files it includes too: its values by key, and the files they come from.

import { resolve } from 'node:path';
import { git, tryGit } from '../../../build/git.mjs';

const LOCAL_SCOPES = ['local', 'worktree'];

/** The one key a kit's installer may change in the local configuration: the setup runs every git call after it with hooks off. */
export const HOOKS_PATH = 'core.hookspath';

/** The local configuration of `root` as `{values, files}`, `values` each key's values in order, `files` the absolute paths of the files they come from; null when git cannot read it. */
export function localConfig(root) {
  const listed = tryGit(['config', '--list', '--show-scope', '--show-origin', '--includes', '-z'], root);
  if (!listed.ok) return null;
  const fields = listed.raw.split('\0');
  const values = new Map();
  const files = new Set();
  for (let at = 0; at + 2 < fields.length; at += 3) {
    const [scope, origin, entry] = fields.slice(at, at + 3);
    if (!LOCAL_SCOPES.includes(scope)) continue;
    if (origin.startsWith('file:')) files.add(resolve(root, origin.slice('file:'.length)));
    const cut = entry.indexOf('\n');
    const key = cut === -1 ? entry : entry.slice(0, cut);
    values.set(key, [...(values.get(key) ?? []), cut === -1 ? null : entry.slice(cut + 1)]);
  }
  return { values, files: [...files] };
}

/** The files the local configuration of `root` may be read from: its own, that of the worktree, and every file `config` includes. */
export const configFiles = (root, config) => [...new Set([...['config', 'config.worktree'].map((name) => resolve(root, git(['rev-parse', '--git-path', name], root))), ...(config?.files ?? [])])];

/** The keys whose values differ between the configurations `before` and `after`, as git names them. */
export function keysChanged(before, after) {
  const keys = new Set([...before.values.keys(), ...after.values.keys()]);
  return [...keys].filter((key) => JSON.stringify(before.values.get(key)) !== JSON.stringify(after.values.get(key))).sort();
}
