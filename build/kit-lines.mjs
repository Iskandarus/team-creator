// The lines of .gitignore that let git see the default kit's files under .claude/: which places there the kit fills, by its own list of files, and what the project has in each of them.

import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST_FILE, classify, readManifest } from '../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { hasLinkedAncestor } from './ownership.mjs';

const PINNED = fileURLToPath(new URL('../.kit/', import.meta.url));
const CLAUDE = '.claude/';
const GLOB = /[*?[\\]/;

function filesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)).map((path) => `${entry.name}/${path}`) : [entry.name]));
}

/** The paths the creator's pinned copy of the default kit has in a project, its seeds among them. */
export function pinnedPaths() {
  const manifest = readManifest(readFileSync(join(PINNED, MANIFEST_FILE)));
  const entries = filesUnder(join(PINNED, manifest.root)).map((path) => ({ path: `${manifest.root}${path}`, mode: '100644' }));
  const { kit, seeds } = classify(manifest, entries);
  return [...kit.keys(), ...seeds.keys()];
}

/** The folder or file directly under .claude/ that holds `path`, a folder with its slash. */
const placeOf = (path) => path.split('/').slice(0, 2).join('/') + (path.split('/').length > 2 ? '/' : '');

/** The places directly under .claude/ the files `ships` of a kit lie in, sorted, each with the line that lets git see it and the files there. */
export function placesOf(ships) {
  const claude = ships.filter((path) => path.startsWith(CLAUDE));
  return [...new Set(claude.map(placeOf))].sort().map((place) => ({ place, line: `!${place}`, paths: claude.filter((path) => placeOf(path) === place) }));
}

/** The untracked entries on disk at `path`; a link, a repository of its own and what git tracks as one entry are not entered. */
function untrackedAt(root, path, tracked) {
  const entry = lstatSync(join(root, path), { throwIfNoEntry: false });
  if (entry === undefined || tracked.has(path)) return [];
  if (!entry.isDirectory()) return [path];
  const names = readdirSync(join(root, path));
  return names.includes('.git') ? [path] : names.flatMap((name) => untrackedAt(root, `${path}/${name}`, tracked));
}

/** The places of `ships` a line of .gitignore may open in the project at `root`, each with the untracked files `present` in it; not one git cannot answer for: behind a link, in a submodule of the project, or with a file whose name git reads as a pattern. */
export function openablePlaces(root, ships, trackedPaths) {
  const tracked = new Set(trackedPaths);
  return placesOf(ships)
    .filter(({ place, paths }) => !tracked.has(place.replace(/\/$/, '')) && !paths.some((path) => hasLinkedAncestor(root, path)))
    .map((each) => ({ ...each, present: untrackedAt(root, each.place.replace(/\/$/, ''), tracked) }))
    .filter(({ present }) => !present.some((path) => GLOB.test(path)));
}
