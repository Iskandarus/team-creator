// The kit a team spec names: the owner's kit read from the creator's pinned copy, any other kit checked statically first and its seeds read from the commit the check read.

import { pinnedSeed } from '../../build/render/kit/seeds.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { inspectKit } from './check.mjs';

/** The spellings of the owner's kit; any other source is a foreign kit and is checked. */
export const OWNERS_KIT = ['https://github.com/Iskandarus/autopilot-kit', 'https://github.com/Iskandarus/autopilot-kit.git', 'git@github.com:Iskandarus/autopilot-kit.git'];

export const isOwnersKit = (source) => OWNERS_KIT.includes(source);

/** The line the build and the edit stop with when the named kit fails the check. */
export function kitStop({ source, ref, missing, reason }) {
  const kit = `the kit at ${ref} of ${source}`;
  if (reason !== undefined) return `${kit} cannot be read, and nothing was written: ${reason}`;
  return [`${kit} is not fit to build a team, and nothing was written; it lacks:`, ...missing.map((item) => `- ${item}`)].join('\n');
}

function readerOf(seeds) {
  const texts = new Map([...seeds].map(([path, entry]) => [path, String(entry.bytes).replace(/\r\n/g, '\n')]));
  return (path) => {
    if (!texts.has(path)) throw new Error(`the checked kit holds no seed ${path}`);
    return texts.get(path);
  };
}

/** The reader of the seeds of the spec's `kit`: the pinned kit's for none or the owner's, else the checked commit's; a kit that fails the check stops with a SpecError. */
export function kitSeeds(kit) {
  if (kit === null || isOwnersKit(kit.source)) return pinnedSeed;
  const { answer, seeds } = inspectKit(kit.source, kit.ref);
  if (!answer.ok) throw new SpecError(kitStop(answer));
  return readerOf(seeds);
}
