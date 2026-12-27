// Reads the description a kit carries at the root of its repository (references/setup/kit-description.md): as data, with what this creator does not know left out, and the rest as strictly as any profile.

import { ProfileError, refuse, validProfile } from '../format.mjs';
import { refuseRepeated } from '../ux/settings.mjs';
import { refuseHidden } from './hidden.mjs';
import { isObject, knownPart } from './known.mjs';
import { settingsOf } from './settings.mjs';

export const DESCRIPTION_FILE = 'autopilot-kit.profile.json';

const TAG_WORD = '<tag>';

/** A description that does not fit: its message names the field and never a value. */
export class DescriptionError extends Error {
  constructor(field, problem) {
    super(`kit description: ${field} ${problem}.`);
  }
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new DescriptionError('the file', 'is not valid JSON');
  }
}

function withTag(install, { tag }) {
  if (tag === undefined || !isObject(install) || typeof install.run !== 'string') return install;
  return { ...install, run: install.run.replaceAll(TAG_WORD, () => tag) };
}

/** The description in `text` of the kit read at the `pin` of `source`, as `{profile, settings, leftOut, placeOf}`: its profile as `validProfile` gives it, its settings, the places left out, and the reader of a place of the two as its place in the file; stops with a DescriptionError at the first field that does not fit. */
export function readDescription(text, { source, pin }) {
  const raw = parsed(text);
  if (!isObject(raw)) throw new DescriptionError('the file', 'must be a JSON object');
  const { known, leftOut, placeOf } = knownPart(raw);
  const { settings, install, ...rest } = known;
  try {
    const profile = validProfile({ source, pin, ...(install === undefined ? {} : { install: withTag(install, pin) }), ...rest });
    const asked = settingsOf(settings);
    refuseRepeated(profile.capabilities, asked.map(({ field }) => field), refuse);
    refuseHidden(known);
    return { profile, settings: asked, leftOut, placeOf };
  } catch (error) {
    if (error instanceof ProfileError) throw new DescriptionError(placeOf(error.field), error.problem);
    throw error;
  }
}
