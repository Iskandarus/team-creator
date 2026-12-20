// The setup on the pinned kit: the owner's kit with its older tags, a team merged with or without the line of the kit's state folder, and the machine's resources folder of a run.

import { git } from '../../support.mjs';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { placeCopy } from '../../../.kit/kit/scripts/autopilot/resources/machine/placement.mjs';
import { MANIFEST_FILE, classify, readManifest } from '../../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { CLONE, KIT, filesUnder, specOf, tempFolder } from '../../support.mjs';
import { mergedOn } from '../copied-kit/support.mjs';
import { ownersHook } from '../flagged/support.mjs';
import { LOADER } from '../kit-check/named-kit.mjs';
import { PINNED_TAG, fakeKit, swap } from '../kit-check/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { oldKitSource, releaseSource } from '../support.mjs';

export const IGNORE_FILE = '.gitignore';
export const STATE_LINE = '.autopilot/';

const UNKNOWN_TO_V6 = ['relayName', 'handoffTokens', 'remote', 'tasks', 'liftedBans', 'autoMerge', 'release'];
const TOP_LEVEL = /^const TOP = \[.*\];$/m;

const withoutNewFields = (loader) => swap(loader, TOP_LEVEL, UNKNOWN_TO_V6.reduce((line, field) => swap(line, `, '${field}'`, ''), TOP_LEVEL.exec(loader)[0]));

/** The owner's kit with the real first tag, the pinned files as v6 with the top-level fields v6 knew, and the pinned tag. */
export function ownersKit() {
  const kit = fakeKit('v6', { change: (tree) => tree.edit(LOADER, withoutNewFields) });
  for (const [tag, { bare }] of [['v1', oldKitSource('v1')], [PINNED_TAG, releaseSource(PINNED_TAG)]]) git(['fetch', '-q', '--no-tags', bare, `refs/tags/${tag}:refs/tags/${tag}`], kit.bare);
  return kit;
}

/** The go-cli team merged on the owner's kit at `source`, with the kit of the spec `named` when given. */
export const ownersProject = (source, named) => mergedOn({ ...specOf('go-cli'), ...(named === undefined ? {} : { kit: named }) }, source.url);

/** The stand-in gh of a setup on the owner's kit at `source`, its resources folder of the machine `folder`. */
export const ownersSetup = (source, folder = tempFolder('kit-pin-machine-')) => namedSetup({ standIn: source.url }, { AUTOPILOT_RESOURCES_DIR: folder });

/** Commits and pushes `text` as the project's .gitignore, or its removal for null; answers the new main. */
export function commitIgnores(repo, text) {
  const file = join(repo, IGNORE_FILE);
  if (text === null) rmSync(file);
  else writeFileSync(file, text);
  git(['add', '-A', '--', IGNORE_FILE], repo);
  git(['commit', '-q', '-m', 'Choose what git ignores'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return git(['rev-parse', 'main'], repo);
}

/** Has git of `repo` refuse each commit whose message starts a line with `words`, and no other. */
export const refuseCommit = (repo, words) => ownersHook(repo, 'commit-msg', `if grep -q "^${words}" "$1"; then exit 1; fi`);

/** The pinned kit's files, path to bytes. */
function pinnedFiles() {
  const entries = filesUnder(KIT).map((path) => ({ path: `kit/${path}`, mode: '100644', type: 'blob' }));
  const { kit } = classify(readManifest(readFileSync(join(CLONE, '.kit', MANIFEST_FILE))), entries);
  return new Map([...kit.keys()].map((path) => [path, readFileSync(join(KIT, path))]));
}

/** A resources folder of the machine that holds the queue command of the pinned kit, placed as `tag`. */
export function machineHolding(tag) {
  const folder = tempFolder('kit-pin-machine-');
  const { status, line } = placeCopy(tag, pinnedFiles(), { dir: join(folder, 'resources') });
  if (status !== 'placed') throw new Error(line);
  return folder;
}

/** Every file of `folder` with its bytes, as text to compare. */
export const bytesUnder = (folder) => Object.fromEntries(filesUnder(folder).map((path) => [path, readFileSync(join(folder, path), 'latin1')]));

/** The tag of the queue command the resources folder of the machine `folder` holds. */
export const placedTag = (folder) => JSON.parse(readFileSync(join(folder, 'resources', 'autopilot-kit', 'stamp.json'), 'utf8')).tag;
