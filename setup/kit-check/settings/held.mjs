// Which settings a kit has, read as text from its files and never run: the pinned copy, the kit at the pin a spec names, or the one installed in a project.

import { existsSync, readFileSync } from 'node:fs';
import { LOCK_FILE } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes } from '../../../build/git.mjs';
import { kitOf } from '../../../build/render/kit/value.mjs';
import { holdsInside } from '../check.mjs';
import { readPinned } from '../pin.mjs';
import { kitPath } from '../profile/project/into.mjs';
import { isPinnedKit, shippedProfile } from '../profile/shipped.mjs';
import { KIT_SETTINGS, SETTING_FILES, SETTING_NAMES } from './table.mjs';

const PINNED = new URL('../../../.kit/kit/', import.meta.url);

const inOrder = (...lists) => SETTING_NAMES.filter((name) => lists.some((list) => list.includes(name)));

/** The names among `names` whose items the kit does not hold, its files given by `entryOf`, a reader of a path to its entry. */
const notHeld = (names, entryOf) => KIT_SETTINGS.filter(({ name, items }) => names.includes(name) && !items.every((item) => {
  const entry = entryOf(item.path);
  return Boolean(entry?.bytes) && holdsInside(entry, item);
})).map(({ name }) => name);

function pinnedEntry(path) {
  const file = new URL(path, PINNED);
  return existsSync(file) ? { bytes: readFileSync(file) } : undefined;
}

/** The names among `names` the kit of `profile` cannot have whatever its files hold: all of them with a loader of its own, else those that need a capability it lacks. */
export function lackedByProfile(names, profile) {
  const kit = kitOf(profile);
  return KIT_SETTINGS.filter(({ name, needs }) => names.includes(name) && (!kit.own.config || kit.lacks[needs] === true)).map(({ name }) => name);
}

/** The paths of the files that show the settings in the tree of the kit of `profile`. */
export const settingFilesOf = ({ install }) => SETTING_FILES.map((path) => kitPath(install.into, path));

/** The names among `names` the kit of `profile` lacks, its files read already as `files`, a map of path to entry. */
export const lackedInFiles = (names, files, profile) => inOrder(lackedByProfile(names, profile), notHeld(names, (path) => files.get(kitPath(profile.install.into, path))));

/** The profile a kit of the spec is read by: its own, else the shipped one at the source and the tag the spec names. */
function profileOf(kit) {
  if (kit === null) return shippedProfile();
  return kit.profile ?? { ...shippedProfile(), source: kit.source, pin: { tag: kit.ref } };
}

/** The names among `names` that `kit`, as the spec reader gives it, lacks, as `{lacks, profile, entryOf}`, or `{reason}` when it cannot be read; `profile` is the one it is read by, and `entryOf` gives the entry of one of its files that show the settings or of `also`, and nothing for a kit whose profile rules every name out, which is not read. The pinned kit is never fetched. */
export function lackedByKit(names, kit, also = []) {
  const profile = profileOf(kit);
  const lacks = lackedByProfile(names, profile);
  if (lacks.length === names.length) return { lacks, profile, entryOf: () => undefined };
  if (isPinnedKit(kit)) return { lacks: inOrder(lacks, notHeld(names, pinnedEntry)), profile, entryOf: pinnedEntry };
  const inKit = (path) => kitPath(profile.install.into, path);
  const read = readPinned(profile, [...settingFilesOf(profile), ...also.map(inKit)]);
  if (read.reason !== undefined) return { reason: read.reason };
  return { lacks: lackedInFiles(names, read.kit, profile), profile, entryOf: (path) => read.kit.get(inKit(path)) };
}

/** The names among `names` the kit installed in the project at `root` lacks, read from the commit HEAD; none when HEAD holds no lock of a kit. */
export function lackedByInstalled(names, root) {
  if (names.length === 0 || headBytes(root, LOCK_FILE) === null) return [];
  return notHeld(names, (path) => ({ bytes: headBytes(root, path) }));
}
