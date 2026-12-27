// Finds a value or a key in the team spec that has the shape of a token, so the build refuses it by the field that holds it.

import { SECRET_PROBLEM, refuse } from '../fields.mjs';

const SHAPES = [
  /\b\d{6,12}:[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{10,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\b(?:sk|rk)-[A-Za-z0-9_-]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export const looksSecret = (value) => SHAPES.some((shape) => shape.test(value));

const KEY_PROBLEM = 'has a key that holds a secret: name its environment variable instead';

function* strings(value, field) {
  if (typeof value === 'string') yield [value, field, SECRET_PROBLEM];
  else if (Array.isArray(value)) for (const [index, item] of value.entries()) yield* strings(item, `${field}[${index}]`);
  else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      yield [key, field, KEY_PROBLEM];
      yield* strings(item, field ? `${field}.${key}` : key);
    }
  }
}

/** The first value or key of `raw` shaped like a secret, as the field that holds it and what is wrong, or null when there is none. */
export function secretIn(raw) {
  for (const [value, field, problem] of strings(raw, '')) if (looksSecret(value)) return { field, problem };
  return null;
}

/** Refuses the first value or key shaped like a secret, naming the field that holds it and never the secret. */
export function refuseSecrets(raw) {
  const secret = secretIn(raw);
  if (secret !== null) refuse(secret.field, secret.problem);
}
