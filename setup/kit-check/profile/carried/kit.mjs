// The description of a kit at one commit of its source: the file the kit carries, checked against that commit, or the shipped profile less what the commit lacks; nothing of the kit runs.

import { filesOf, isRegular, withKitAt } from '../../pin.mjs';
import { shippedProfile } from '../shipped.mjs';
import { DESCRIPTION_FILE, DescriptionError, readDescription } from './description.mjs';
import { missingOf, pathsToRead, placesOf } from './places.mjs';
import { lessLacked } from './shipped-less.mjs';

/** The text of the description `kit` carries, or undefined when its commit has nothing at that path; anything but a plain file there stops with a DescriptionError. */
export function carriedText({ entries, bytesOf }) {
  const entry = entries.find(({ path }) => path === DESCRIPTION_FILE || path.startsWith(`${DESCRIPTION_FILE}/`));
  if (entry === undefined) return undefined;
  if (entry.path !== DESCRIPTION_FILE || !isRegular(entry)) throw new DescriptionError('the file', 'is not a plain file');
  return String(bytesOf(entry));
}

function byItsOwn(kit, text, extraOf) {
  const { profile, settings, leftOut, placeOf } = readDescription(text, kit);
  const places = placesOf(profile, settings);
  const files = filesOf(kit, profile.install.way, [...pathsToRead(profile, places), ...extraOf(profile)]);
  const missing = missingOf(places, files, placeOf);
  return missing.length > 0 ? { missing } : { profile, settings, leftOut, placeOf, files: files.kit };
}

function byTheShipped(kit, extraOf) {
  const whole = { ...shippedProfile(), source: kit.source, pin: kit.pin };
  const files = filesOf(kit, whole.install.way, [...pathsToRead(whole, placesOf(whole)), ...extraOf(whole)]);
  const { profile, without, missing } = lessLacked(whole, files);
  return missing === undefined ? { profile, settings: [], without, files: files.kit } : { missing };
}

/** How the opened kit `kit`, `{source, pin, commit, entries, bytesOf}` as `withKitAt` gives it, is described, `by` itself (`kit`) or by the `shipped` profile: `{commit, by, profile, settings, files}` with `leftOut`, the places of its own file this creator does not know, and `placeOf`, the reader of a place of the settings as its place in the file, or `without`, the items of the shipped profile it lacks; `files` has the bytes of the seeds and of the paths `extraOf(profile)` names. Else `{commit, by, missing}` with the items it does not hold, or `{commit, by, reason}` for a description that does not fit. */
export function describeOpened(kit, extraOf = () => []) {
  const { commit } = kit;
  try {
    const text = carriedText(kit);
    return text === undefined ? { commit, by: 'shipped', ...byTheShipped(kit, extraOf) } : { commit, by: 'kit', ...byItsOwn(kit, text, extraOf) };
  } catch (error) {
    if (error instanceof DescriptionError) return { commit, by: 'kit', reason: error.message };
    throw error;
  }
}

/** How the kit at the `pin` of `source` is described, as `describeOpened` gives it, or `{reason}` when it cannot be read. */
export const describeAt = (named) => withKitAt(named, (kit) => describeOpened(kit));
