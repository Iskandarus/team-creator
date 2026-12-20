// The kit a team spec names: the owner's kit read from the creator's pinned copy, any other kit and every kit its spec describes checked statically first and its seeds read from the commit the check read.

import { isDeepStrictEqual } from 'node:util';
import { pinnedPaths } from '../../build/kit-lines.mjs';
import { pinnedSeed } from '../../build/render/kit/seeds.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { inspectKit } from './check.mjs';
import { inspectProfile, startingText } from './describe.mjs';
import { shippedProfile } from './profile/shipped.mjs';

/** The spellings of the owner's kit; any other source is a foreign kit and is checked. */
export const OWNERS_KIT = ['https://github.com/Iskandarus/autopilot-kit', 'https://github.com/Iskandarus/autopilot-kit.git', 'git@github.com:Iskandarus/autopilot-kit.git'];

export const isOwnersKit = (source) => OWNERS_KIT.includes(source);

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

function readerOf(seeds) {
  const texts = new Map([...seeds].map(([path, entry]) => [path, String(entry.bytes).replace(/\r\n/g, '\n')]));
  return (path) => {
    if (!texts.has(path)) throw new Error(`the checked kit holds no seed ${path}`);
    return texts.get(path);
  };
}

function describedSeeds({ ref, profile }) {
  const { answer, files } = inspectProfile(profile);
  if (!answer.ok) throw new SpecError(describedStop(answer));
  const seeds = [...profile.install.seeds, ...startingText(profile.capabilities)].filter(({ path }) => files.has(path)).map(({ path }) => [path, files.get(path)]);
  return { seed: readerOf(seeds), profile, ...(ref === undefined ? {} : { commit: answer.commit }), ...(isDeepStrictEqual(profile, shippedProfile()) ? { ships: pinnedPaths() } : {}) };
}

/** What a team takes from the spec's `kit`, as `{seed, profile, commit, ships}`: the reader of its seeds and of the starting text of its configuration, the pinned kit's for none or the owner's and else the checked commit's, its profile, for a profile named by a tag the commit the check read, and for the default kit alone the paths it ships; a kit that fails the check stops with a SpecError. */
export function kitSeeds(kit) {
  if (kit?.profile !== undefined) return describedSeeds(kit);
  if (kit === null || isOwnersKit(kit.source)) return { seed: pinnedSeed, profile: shippedProfile(), ships: pinnedPaths() };
  const { answer, seeds } = inspectKit(kit.source, kit.ref);
  if (!answer.ok) throw new SpecError(kitStop(answer));
  return { seed: readerOf(seeds), profile: shippedProfile() };
}
