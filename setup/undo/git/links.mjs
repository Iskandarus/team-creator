// The links where git is about to write the project, at a path or on the way to it, which an undo moves out of the way first and a setup that went through does not switch back through, since git on Windows takes a junction for a folder and writes or removes through it; but those git holds as links and those that stood there, to the same place, before the setup ran.

import { mkdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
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

/** The target of the link at `path` of `root`, or undefined. */
function targetOf(root, path) {
  try {
    return readlinkSync(join(root, path));
  } catch {
    return undefined;
  }
}

/** The first link on the way to each folder of `listed`, the paths of `root` as git lists them (a folder with a trailing slash), by its target. */
export function linksAmong(root, listed) {
  const known = new Map();
  const folders = new Set(listed.map((path) => (path.endsWith('/') ? path.slice(0, -1) : path.slice(0, Math.max(path.lastIndexOf('/'), 0)))).filter(Boolean));
  const links = new Set([...folders].map((folder) => firstLink(root, folder, known)).filter((link) => link !== undefined));
  return new Map([...links].map((link) => [link, targetOf(root, link)]));
}

/** Those of the links `stood`, by target, that stand in `root` at the same path with the same target now: the owner's arrangement, which git writes through as a plain switch does. */
export const standing = (root, stood = new Map()) => [...stood].filter(([link, target]) => target !== undefined && kindOf(root, link) === 'link' && targetOf(root, link) === target).map(([link]) => link);

/** Puts back each of `owners`, by target in `stood`, that is gone, as git for Windows removes a junction it takes for a folder it leaves empty, a junction itself there; answers those not in place. */
export function ownersBack(root, owners, stood) {
  return owners.filter((link) => {
    if (kindOf(root, link) !== undefined) return targetOf(root, link) !== stood.get(link);
    try {
      mkdirSync(dirname(join(root, link)), { recursive: true });
      symlinkSync(stood.get(link), join(root, link), 'junction');
      return false;
    } catch {
      return true;
    }
  });
}

/** The step that names the links `missing` ownersBack could not put back, as `named` puts them in words. */
export const ownersMissing = (missing, named) => `put back ${missing.length === 1 ? 'the link' : 'the links'} ${named}, which the project had before the setup`;

/** Whether the index of `root` holds `link` as a link to where it leads and git itself sees it unchanged, so that git writes and removes it as a link. */
function gitsOwn(root, link) {
  const entry = tryGit(['--literal-pathspecs', 'ls-files', '-s', '-z', '--', link], root);
  return entry.ok && entry.raw.startsWith('120000 ') && fromGit(root, link);
}

/** The links at or on the way to `paths` of `root`, each once, but those git holds as links and those of `owners`. */
export function linksOnTheWay(root, paths, owners = []) {
  const known = new Map();
  return [...new Set(paths.map((path) => firstLink(root, path, known)).filter((link) => link !== undefined))].filter((link) => !owners.includes(link) && !gitsOwn(root, link)).sort();
}

/** The step of a switch back to `base` not made since what it writes could not be read. */
export const unreadSwitch = (base) => `read what the switch back to ${base} writes, and did not switch there`;

/** The step that says why a switch of `root` to `base` is not made where it would write through a link that did not stand as `stood` tells, by target, before the setup ran, or where what it writes cannot be read; null where it is made. */
export function throughLinks(root, base, stood) {
  let links;
  try {
    links = linksOnTheWay(root, changedSince(root, base), standing(root, stood));
  } catch {
    return unreadSwitch(base);
  }
  if (links.length === 0) return null;
  return `switch back to ${base}, which would write through ${links.length === 1 ? 'the link' : 'the links'} ${links.join(', ')}; the owner removes ${links.length === 1 ? 'it' : 'them'} before switching`;
}

/** Whether `path` is one of `links` or lies under one. */
export const throughAny = (links, path) => links.some((link) => path === link || path.startsWith(`${link}/`));
