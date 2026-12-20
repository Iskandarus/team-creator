// The characters Unicode draws as nothing, refused in every text a kit's own description keeps, so no part of it is hidden from the owner who reads it.

import { at, refuse } from '../format.mjs';
import { textProblem } from '../items.mjs';

const HIDDEN = /\p{Default_Ignorable_Code_Point}/u;

export const holdsHidden = (text) => HIDDEN.test(text);

/** Stops with a ProfileError at the first text in `value`, the part of a description at `field`, that holds a hidden character. */
export function refuseHidden(value, field = '') {
  if (typeof value === 'string' && holdsHidden(value)) refuse(field, textProblem());
  if (typeof value !== 'object' || value === null) return;
  for (const [key, part] of Object.entries(value)) refuseHidden(part, Array.isArray(value) ? `${field}[${key}]` : at(field, key));
}
