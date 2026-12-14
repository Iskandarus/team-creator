// The texts of a proposal and of an edit on a profile, and the loop profile with state folders.

import { validProfile } from '../../../../setup/kit-check/profile/format.mjs';
import { loopProfile } from '../../../setup/kit-profile/support.mjs';
import { proposalBody } from '../../../../build/render/body.mjs';
import { editBody } from '../../../../edit/body.mjs';

export const KIT = { url: 'https://example.com/kit.git', commit: 'a'.repeat(40) };

/** The loop's profile without what it has beyond, with `changes` over its fields. */
export const loopOn = (changes = {}) => validProfile(loopProfile(KIT, { beyond: undefined, ...changes }));

/** The lines of the description of a new team. */
export const proposalLines = (given) => proposalBody({ build: {}, form: 'not used', ...given }).split('\n');

/** The lines of the description of an edit. */
export const editLines = (given) => editBody({ build: {}, form: 'not used', ...given }).split('\n');

/** The lines of the section `heading` of `lines`, or null when they have none. */
export function under(lines, heading) {
  const start = lines.indexOf(heading);
  if (start === -1) return null;
  const end = lines.findIndex((line, index) => index > start && /^#{2,3} /.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end).filter(Boolean);
}
