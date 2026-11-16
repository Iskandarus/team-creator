// The field readers of the team spec: each refuses with a line that names the field and never a value.

export const SPEC = 'team spec';

export const SECRET_PROBLEM = 'holds a secret: name its environment variable instead';

const SECRET_KEY = /token|secret|password|passwd|credential|apikey|api_key|key$/i;

export class SpecError extends Error {}

export const refuse = (field, problem) => {
  throw new SpecError(`${SPEC}: ${field || 'the spec'} ${problem}.`);
};

export const join = (field, key) => (field ? `${field}.${key}` : key);

export function object(value, field, keys, required = []) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(field, 'must be an object');
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) refuse(join(field, key), SECRET_KEY.test(key) ? SECRET_PROBLEM : 'is not a field');
  }
  for (const key of required) if (value[key] === undefined) refuse(join(field, key), 'is missing');
  return value;
}

export function text(value, field, pattern = /\S/, problem = 'is missing or not of its form') {
  if (typeof value !== 'string' || !pattern.test(value)) refuse(field, problem);
  return value;
}

export function list(value, field, each, { empty = false } = {}) {
  if (!Array.isArray(value) || (!empty && value.length === 0)) refuse(field, empty ? 'must be a list' : 'must be a list that is not empty');
  return value.map((item, index) => each(item, `${field}[${index}]`));
}

export const texts = (value, field) => list(value ?? [], field, (item, at) => text(item, at), { empty: true });

export const VARIABLE = /^[A-Z][A-Z0-9_]*$/;
export const NAME = /^[a-z][a-z0-9-]*$/;

export const variable = (value, field) => text(value, field, VARIABLE, 'is not the name of an environment variable');

export function folder(value, field) {
  text(value, field);
  if (value.startsWith('/') || /^[A-Za-z]:/.test(value) || value.includes('\\') || value.split('/').includes('..')) refuse(field, 'must be a folder inside the project');
  return value.endsWith('/') ? value : `${value}/`;
}

export function oneOf(value, field, allowed) {
  if (!allowed.includes(value)) refuse(field, `must be one of ${allowed.join(', ')}`);
  return value;
}
