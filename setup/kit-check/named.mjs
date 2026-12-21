// The kit a team spec names: a kit its spec describes checked statically against that profile, and any other read at one version, the one the spec names or the newest of its source, by the description that version carries or the shipped one less what it lacks.

import { SpecError } from '../../build/spec/fields.mjs';
import { inspectProfile, startingText } from './describe.mjs';
import { isOwnersKit, shippedProfile } from './profile/shipped.mjs';
import { filesOf, lackedByInstalled, lackedByProfile, lackedInFiles, lackedInVersion, settingFilesOf } from './settings/held.mjs';
import { newestVersion } from './version/listed.mjs';
import { readVersion } from './version/read.mjs';
import { newestStop } from './version/stops.mjs';

export { isOwnersKit };

/** The line the build and the edit stop with when the named kit fails the check. */
export function kitStop({ source, ref, missing, reason }) {
  const kit = `the kit at ${ref} of ${source}`;
  if (reason !== undefined) return `${kit} cannot be read, and nothing was written: ${reason}`;
  return [`${kit} is not fit to build a team, and nothing was written; it lacks:`, ...missing.map((item) => `- ${item}`)].join('\n');
}

/** The line the build and the edit stop with when the kit is not as the profile of the spec describes it. */
export function describedStop({ source, pin, missing, reason }) {
  if (reason !== undefined) return kitStop({ source, ref: pin.tag ?? pin.commit, reason });
  return [`the kit at ${pin.tag ?? pin.commit} of ${source} is not as its profile describes it, and nothing was written; it does not hold:`, ...missing.map((item) => `- ${item}`)].join('\n');
}

/** Stops with a SpecError when `lacks`, names of settings the kit at `ref` or `commit` of `source` has not, holds any. */
export function refuseLacked({ source, ref, commit }, lacks) {
  if (lacks.length > 0) throw new SpecError(`the kit at ${ref ?? commit} of ${source} has no setting ${lacks.join(', ')}, and nothing was written: leave it out of the team spec, or name a kit that has it`);
}

/** Stops with a SpecError when the kit installed in the project at `root` has not every one of `settings`, names of the table of the settings. */
export const refuseNotInstalled = (settings, root) => refuseInstalledLacks(lackedByInstalled(settings, root));

/** Stops with a SpecError when `lacks`, names of settings the kit installed in the project has not, holds any. */
export function refuseInstalledLacks(lacked) {
  const lacks = lacked.join(', ');
  if (lacks !== '') throw new SpecError(`the kit installed in the project has no setting ${lacks}, and nothing was written: the owner updates the kit first, or ${lacks} is left out of the team spec`);
}

function readerOf(seeds) {
  const texts = new Map([...seeds].map(([path, entry]) => [path, String(entry.bytes).replace(/\r\n/g, '\n')]));
  return (path) => {
    if (!texts.has(path)) throw new Error(`the checked kit holds no seed ${path}`);
    return texts.get(path);
  };
}

function describedSeeds(kit, settings) {
  const { ref, profile } = kit;
  refuseLacked(kit, lackedByProfile(settings, profile));
  const { answer, files } = inspectProfile(profile, settings.length === 0 ? [] : settingFilesOf(profile));
  if (!answer.ok) throw new SpecError(describedStop(answer));
  refuseLacked(kit, lackedInFiles(settings, files, profile));
  const seeds = [...profile.install.seeds, ...startingText(profile.capabilities)].filter(({ path }) => files.has(path)).map(({ path }) => [path, files.get(path)]);
  const isDefault = isOwnersKit(profile.source) && profile.install.way === 'manifest';
  return { seed: readerOf(seeds), profile, files: filesOf(files, profile), ...(ref === undefined ? {} : { commit: answer.commit }), ...(isDefault ? { ships: [...files.keys()] } : {}) };
}

/** The version of the kit `kit` names, by its source and tag, the owner's kit for none: the tag it names, else the newest of its source with the commit the source lists for it; a source that cannot be listed stops with a SpecError. */
export function namedVersion(kit) {
  const source = kit?.source ?? shippedProfile().source;
  if (kit?.ref !== undefined) return { source, tag: kit.ref };
  const newest = newestVersion(source);
  if (newest.reason !== undefined) throw new SpecError(newestStop(source, newest.reason));
  return { source, tag: newest.tag, commit: newest.commit };
}

/** What a team takes from the kit at `named`, a version as `namedVersion` gives it, read once; one that has not every one of `settings` stops with a SpecError. */
export function versionSeeds(named, settings = []) {
  const read = readVersion({ source: named.source, tag: named.tag }, named.commit);
  refuseLacked({ source: named.source, ref: named.tag }, lackedInVersion(settings, read));
  const { source, tag, commit, seed, profile, files, ships, leftOut } = read;
  return { seed, profile, files, ships, leftOut, by: read.by, settings: read.settings, version: { source, tag, ...(commit === undefined ? {} : { commit }) } };
}

/** What a team takes from the spec's `kit`, as `{seed, profile, files, ships}`: the reader of its seeds and of the starting text of its configuration, its profile, its files as the reader of the clouds takes them, and for the default kit alone the paths it ships; a kit its spec describes also with `commit`, the one the check read when the profile names a tag, and any other with `version`, the one read, `leftOut`, what of its own description this creator does not know, `by`, how it is described, and `settings`, the settings that description lists. `version` overrides the one the spec names. A kit that fails its check, or has not every one of `settings`, stops with a SpecError. */
export function kitSeeds(kit, settings = [], version = undefined) {
  if (kit?.profile !== undefined) return describedSeeds(kit, settings);
  return versionSeeds(version ?? namedVersion(kit), settings);
}
