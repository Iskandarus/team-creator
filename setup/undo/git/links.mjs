// The links where git is about to write the project, at a path or on the way to it, which an undo moves out of the way first and a setup that went through does not switch back through, since git on Windows takes a junction for a folder and writes or removes through it.

import { join } from 'node:path';
import { tryGit } from '../../../build/git.mjs';
import { kindAt } from '../files.mjs';
import { changedSince, fromGit } from './index.mjs';

/** What lies at `path` of `root` as kindAt tells it, undefined where it cannot tell. */
function kindOf(root, path) {
  try {
    return kindAt(join(root, path));
  } catch {
    return undefined;
  }
}

/** The first step of `path` of `root`, a folder on the way or the path itself, where a link stands, or undefined; none past a step that is absent or no folder. `known` keeps what lies at each step looked at. */
function firstLink(root, path, known) {
  const parts = path.split('/');
  for (let count = 1; count <= parts.length; count += 1) {
    const step = parts.slice(0, count).join('/');
    if (!known.has(step)) known.set(step, kindOf(root, step));
    const kind = known.get(step);
    if (kind === 'link') return step;
    if (kind !== 'folder') return undefined;
  }
  return undefined;
}

/** Whether the index of `root` holds `link` as a link to where it leads, which git writes and removes as a link. */
function gitsOwn(root, link) {
  const entry = tryGit(['--literal-pathspecs', 'ls-files', '-s', '-z', '--', link], root);
  return entry.ok && entry.raw.startsWith('120000 ') && fromGit(root, link);
}

/** The links at or on the way to `paths` of `root`, each once, but those git holds as links. */
export function linksOnTheWay(root, paths) {
  const known = new Map();
  return [...new Set(paths.map((path) => firstLink(root, path, known)).filter((link) => link !== undefined))].filter((link) => !gitsOwn(root, link)).sort();
}

/** The step that says why a switch of `root` to `base` is not made where it would write through a link, or null where it would not. */
export function throughLinks(root, base) {
  let links;
  try {
    links = linksOnTheWay(root, changedSince(root, base));
  } catch {
    return null;
  }
  if (links.length === 0) return null;
  return `switch back to ${base}, which would write through ${links.length === 1 ? 'the link' : 'the links'} ${links.join(', ')}; the owner removes ${links.length === 1 ? 'it' : 'them'} before switching`;
}

/** Whether `path` is one of `links` or lies under one. */
export const throughAny = (links, path) => links.some((link) => path === link || path.startsWith(`${link}/`));
