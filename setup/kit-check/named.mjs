// The kit a team spec names: the owner's kit read from the creator's pinned copy, any other kit and every kit its spec describes checked statically first and its seeds read from the commit the check read.

import { isDeepStrictEqual } from 'node:util';
import { pinnedPaths } from '../../build/kit-lines.mjs';
import { pinnedSeed } from '../../build/render/kit/seeds.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { inspectKit } from './check.mjs';
import { inspectProfile, startingText } from './describe.mjs';
import { isOwnersKit, shippedProfile } from './profile/shipped.mjs';
import { filesOf, lackedByInstalled, lackedByKit, lackedByProfile, lackedInFiles, settingFilesOf } from './settings/held.mjs';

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

function refuseLacked({ source, ref, commit }, lacks) {
  if (lacks.length > 0) throw new SpecError(`the kit at ${ref ?? commit} of ${source} has no setting ${lacks.join(', ')}, and nothing was written: leave it out of the team spec, or name a kit that has it`);
}

/** Stops with a SpecError when the kit installed in the project at `root` has not every one of `settings`, names of the table of the settings. */
export function refuseNotInstalled(settings, root) {
  const lacks = lackedByInstalled(settings, root).join(', ');
  if (lacks !== '') throw new SpecError(`the kit installed in the project has no setting ${lacks}, and nothing was written: the owner updates the kit first, or ${lacks} is left out of the team spec`);
}

function readerOf(seeds) {
  const texts = new Map([...seeds].map(([path, entry]) => [path, String(entry.bytes).replace(/\r\n/g, '\n')]));
  return (path) => {
    if (!texts.has(path)) throw new Error(`the checked kit holds no seed ${path}`);
    return texts.get(path);
  };
}

/** The pinned seeds for a team on the owner's `kit`, which is read at another tag only for `settings`. */
function ownersSeeds(kit, settings) {
  const profile = shippedProfile();
  const named = kit ?? { source: profile.source, ref: profile.pin.tag };
  const { lacks, files, reason } = lackedByKit(settings, kit);
  if (reason !== undefined) throw new SpecError(kitStop({ ...named, reason }));
  refuseLacked(named, lacks);
  return { seed: pinnedSeed, profile, files, ships: pinnedPaths() };
}

function describedSeeds(kit, settings) {
  const { ref, profile } = kit;
  refuseLacked(kit, lackedByProfile(settings, profile));
  const { answer, files } = inspectProfile(profile, settings.length === 0 ? [] : settingFilesOf(profile));
  if (!answer.ok) throw new SpecError(describedStop(answer));
  refuseLacked(kit, lackedInFiles(settings, files, profile));
  const seeds = [...profile.install.seeds, ...startingText(profile.capabilities)].filter(({ path }) => files.has(path)).map(({ path }) => [path, files.get(path)]);
  return { seed: readerOf(seeds), profile, files: filesOf(files, profile), ...(ref === undefined ? {} : { commit: answer.commit }), ...(isDeepStrictEqual(profile, shippedProfile()) ? { ships: pinnedPaths() } : {}) };
}

/** What a team takes from the spec's `kit`, as `{seed, profile, files, commit, ships}`: the reader of its seeds and of the starting text of its configuration, the pinned kit's for none or the owner's and else the checked commit's, its profile, its files as the reader of the clouds takes them, with their texts only when `settings` names one, for a profile named by a tag the commit the check read, and for the default kit alone the paths it ships; a kit that fails the check, or has not every one of `settings`, stops with a SpecError. */
export function kitSeeds(kit, settings = []) {
  if (kit?.profile !== undefined) return describedSeeds(kit, settings);
  if (kit === null || isOwnersKit(kit.source)) return ownersSeeds(kit, settings);
  const { answer, seeds, kit: files } = inspectKit(kit.source, kit.ref);
  if (!answer.ok) throw new SpecError(kitStop(answer));
  refuseLacked(kit, lackedInFiles(settings, files, shippedProfile()));
  return { seed: readerOf(seeds), profile: shippedProfile(), files: filesOf(files, shippedProfile()) };
}
