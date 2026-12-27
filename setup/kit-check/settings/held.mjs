// Which settings a kit has, read as text from its files and never run: the pinned copy, the kit at the pin a spec names, or the one installed in a project.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { LOCK_FILE } from '../../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { headBytes, headPaths } from '../../../build/git.mjs';
import { kitOf } from '../../../build/render/kit/value.mjs';
import { holdsInside } from '../check.mjs';
import { readPinned } from '../pin.mjs';
import { UX_RULES } from '../profile/capabilities.mjs';
import { DEFAULT_LOADER } from '../profile/config-file.mjs';
import { atProjectPaths, kitPath, projectPath } from '../profile/project/into.mjs';
import { isPinnedKit, shippedProfile } from '../profile/shipped.mjs';
import { CLOUD_PATHS } from './clouds.mjs';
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

/** The files of the pinned copy as the reader of the clouds takes them. */
export const PINNED_FILES = {
  entryOf: pinnedEntry,
  pathsIn: (folder) => (existsSync(new URL(folder, PINNED)) ? readdirSync(new URL(folder, PINNED)).map((name) => `${folder}${name}`) : []),
};

/** The files of the kit of `profile`, read already as `read`, a map of path to entry, as the reader of the clouds takes them. */
export function filesOf(read, { install: { into } }) {
  return {
    entryOf: (path) => read.get(kitPath(into, path)),
    pathsIn: (folder) => [...read.keys()].map((path) => projectPath(into, path)).filter((path) => path.startsWith(folder)),
  };
}

/** The names among `names` the kit of `profile` cannot have whatever its files hold: all of them with a loader of its own, else those that need a capability it lacks, unless the kit's own description lists them among its `listed` settings. */
export function lackedByProfile(names, profile, listed = []) {
  const kit = kitOf(profile);
  const fields = listed.map(({ field }) => field);
  return KIT_SETTINGS.filter(({ name, needs }) => names.includes(name) && (!kit.own.config || (kit.lacks[needs] === true && !fields.includes(name)))).map(({ name }) => name);
}

/** The names among `names` the kit at a version, as `readVersion` gives it, lacks: by its profile and its listed settings, then by its files. */
export const lackedInVersion = (names, { profile, settings, files }) => inOrder(lackedByProfile(names, profile, settings), notHeld(names, files.entryOf));

/** The paths of the files that show the settings and the clouds in the tree of the kit of `profile`. */
export const settingFilesOf = ({ install }) => [...SETTING_FILES, ...CLOUD_PATHS].map((path) => kitPath(install.into, path));

/** The names among `names` the kit of `profile` lacks, its files read already as `files`, a map of path to entry. */
export const lackedInFiles = (names, files, profile) => inOrder(lackedByProfile(names, profile), notHeld(names, (path) => files.get(kitPath(profile.install.into, path))));

/** The profile a kit of the spec is read by: its own, else the shipped one at the source and the tag the spec names. */
function profileOf(kit) {
  if (kit === null) return shippedProfile();
  return kit.profile ?? { ...shippedProfile(), source: kit.source, pin: { tag: kit.ref } };
}

/** The names among `names` that `kit`, as the spec reader gives it, lacks, as `{lacks, profile, files}`, or `{reason}` when it cannot be read; `profile` is the one it is read by, and `files` its files as the reader of the clouds takes them, none for a kit whose profile rules every name out, which is not read. The pinned kit is never fetched. */
export function lackedByKit(names, kit) {
  const profile = profileOf(kit);
  const lacks = lackedByProfile(names, profile);
  if (lacks.length === names.length) return { lacks, profile, files: filesOf(new Map(), profile) };
  if (isPinnedKit(kit)) return { lacks: inOrder(lacks, notHeld(names, pinnedEntry)), profile, files: PINNED_FILES };
  const read = readPinned(profile, settingFilesOf(profile));
  return read.reason === undefined ? { lacks: lackedInFiles(names, read.kit, profile), profile, files: filesOf(read.kit, profile) } : { reason: read.reason };
}

/** The names among `names` the kit installed in the project at `root` lacks, read from the commit HEAD; none when HEAD holds no lock of a kit. */
export function lackedByInstalled(names, root) {
  if (names.length === 0 || headBytes(root, LOCK_FILE) === null) return [];
  return notHeld(names, (path) => ({ bytes: headBytes(root, path) }));
}

function heldOnHead(root, item) {
  if (item.kind === 'folder') return headPaths(root).some((path) => path.startsWith(item.path));
  const bytes = headBytes(root, item.path);
  return bytes !== null && (item.name === undefined || holdsInside({ bytes }, item));
}

/** `profile` without the fields for the UX answers the loader of the kit installed in the project at `root`, read from the commit HEAD, does not know and would refuse; a configuration of the kit's own keeps them all. */
function withKnownUxFields(profile, root) {
  const rules = profile.capabilities[UX_RULES];
  const settings = Object.entries(rules?.settings ?? {});
  if (settings.length === 0 || !kitOf(profile).own.config) return profile;
  const lacked = describedNotInstalled(settings.map(([, field]) => ({ field, held: [{ kind: 'command', path: DEFAULT_LOADER, name: field.split('.')[0] }] })), root);
  if (lacked.length === 0) return profile;
  return { ...profile, capabilities: { ...profile.capabilities, [UX_RULES]: { ...rules, settings: Object.fromEntries(settings.filter(([, field]) => !lacked.includes(field))) } } };
}

/** `profile` without what the kit installed in the project at `root`, read from the commit HEAD, does not read in its configuration: the tier of a role and the fields for the UX answers. */
export const asInstalled = (profile, root) => withKnownUxFields(withHeldTier(profile, root), root);

/** `profile` without the item that shows its kit reads the tier of a role when the installed kit does not hold it. */
function withHeldTier(profile, root) {
  const { roleTier } = atProjectPaths(profile).capabilities.config;
  if (roleTier === undefined || describedNotInstalled([{ field: 'roleTier', held: [roleTier] }], root).length === 0) return profile;
  const { roleTier: dropped, ...config } = profile.capabilities.config;
  return { ...profile, capabilities: { ...profile.capabilities, config } };
}

/** The fields of the `described` settings of a kit's own description whose items the kit installed in the project at `root` does not hold, read from the commit HEAD; none when HEAD holds no lock of a kit. */
export function describedNotInstalled(described, root) {
  if (described.length === 0 || headBytes(root, LOCK_FILE) === null) return [];
  return described.filter(({ held }) => !held.every((item) => heldOnHead(root, item))).map(({ field }) => field);
}
