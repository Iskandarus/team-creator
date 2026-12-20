// The settings a kit's own description gives for the questions to the owner: what each field may hold, and the items of the kit that prove a setting.

import { isDeepStrictEqual } from 'node:util';
import { isKey, under } from '../config-file.mjs';
import { item, line, list, object, refuse } from '../format.mjs';
import { PATH_PROBLEM, holdsUnsafe, readItem, textProblem } from '../items.mjs';
import { holdsHidden } from './hidden.mjs';

/** The fields of a setting, of one of its choices and of one of its clouds, the required ones and then the optional. */
export const SETTING_FIELDS = {
  setting: [['field', 'kind', 'default', 'held', 'question', 'choices'], ['whole', 'above', 'clouds']],
  choice: [['value', 'leads'], []],
  cloud: [['name', 'file', 'section'], []],
};

export const KINDS = ['number', 'yesNo', 'oneOf'];

const LONGEST_QUESTION = 600;
const LONGEST_VALUE = 200;
const CLOUDS_OF = 'checks.runOn';
const VALUE_PROBLEM = `must be at most ${LONGEST_VALUE} characters of JSON with no backtick, control or invisible character`;

/** Whether `kind` is the word of a kind of setting this creator has not. */
export const isUnknownKind = (kind) => typeof kind === 'string' && !KINDS.includes(kind);

/** `value` as JSON, or undefined for one nested too deep to write. */
function jsonOf(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
}

function partsOf(value) {
  if (typeof value !== 'object' || value === null) return [value];
  return Object.entries(value).flatMap(([key, part]) => [key, ...partsOf(part)]);
}

const isBarred = (part) => typeof part === 'string' && (holdsUnsafe(part) || holdsHidden(part));

const isNotFinite = (part) => typeof part === 'number' && !Number.isFinite(part);

function plainValue(value, field) {
  const text = jsonOf(value);
  if (text === undefined || [...text].length > LONGEST_VALUE || partsOf(value).some(isBarred)) refuse(field, VALUE_PROBLEM);
  if (partsOf(value).some(isNotFinite)) refuse(field, 'holds a number that is not finite');
  return value;
}

function questionOf(value, field) {
  line(value, field, LONGEST_QUESTION);
  if (holdsHidden(value)) refuse(field, textProblem(LONGEST_QUESTION));
  return value;
}

function choice(value, field) {
  object(value, field, ...SETTING_FIELDS.choice);
  return { value: plainValue(value.value, `${field}.value`), leads: line(value.leads, `${field}.leads`) };
}

function cloud(value, field) {
  object(value, field, ...SETTING_FIELDS.cloud);
  if (readItem(value.file).kind !== 'file') refuse(`${field}.file`, PATH_PROBLEM);
  return { name: line(value.name, `${field}.name`), file: value.file, section: line(value.section, `${field}.section`) };
}

function numberFields(value, field) {
  const given = SETTING_FIELDS.setting[1].filter((key) => ['whole', 'above'].includes(key) && Object.hasOwn(value, key));
  if (given.length > 0 && value.kind !== 'number') refuse(`${field}.${given[0]}`, 'is only for kind number');
  if (given.includes('whole') && typeof value.whole !== 'boolean') refuse(`${field}.whole`, 'must be true or false');
  if (given.includes('above') && !Number.isFinite(value.above)) refuse(`${field}.above`, 'must be a number');
  return Object.fromEntries(given.map((key) => [key, value[key]]));
}

function choicesOf(value, field) {
  const choices = list(value.choices, `${field}.choices`, choice);
  const repeated = choices.findIndex((one, index) => choices.slice(0, index).some((earlier) => isDeepStrictEqual(earlier.value, one.value)));
  if (repeated !== -1) refuse(`${field}.choices[${repeated}].value`, 'repeats the value of another choice');
  if (value.kind === 'yesNo' && !isDeepStrictEqual(choices.map((one) => one.value).sort(), [false, true])) refuse(`${field}.choices`, 'must be true and false, each once');
  return choices;
}

function setting(value, field) {
  object(value, field, ...SETTING_FIELDS.setting);
  if (!isKey(value.field)) refuse(`${field}.field`, 'is not a dotted name');
  if (!KINDS.includes(value.kind)) refuse(`${field}.kind`, `must be one of ${KINDS.join(', ')}`);
  const bounds = numberFields(value, field);
  const held = list(value.held, `${field}.held`, item);
  if (held.length === 0) refuse(`${field}.held`, 'must name at least one item');
  const question = questionOf(value.question, `${field}.question`);
  const standard = plainValue(value.default, `${field}.default`);
  const choices = choicesOf(value, field);
  if (!choices.some((one) => isDeepStrictEqual(one.value, standard))) refuse(`${field}.default`, 'must be the value of one of its choices');
  if (Object.hasOwn(value, 'clouds') && value.field !== CLOUDS_OF) refuse(`${field}.clouds`, `is only for ${CLOUDS_OF}`);
  const clouds = list(value.clouds, `${field}.clouds`, cloud);
  return { field: value.field, kind: value.kind, ...bounds, default: standard, held, question, choices, ...(clouds.length === 0 ? {} : { clouds }) };
}

/** The settings of a description, `value`, with their items read; stops with a ProfileError at the first field that does not fit. */
export function settingsOf(value) {
  const settings = list(value, 'settings', setting);
  const repeated = settings.findIndex((one, index) => settings.slice(0, index).some((earlier) => under(one.field, earlier.field)));
  if (repeated !== -1) refuse(`settings[${repeated}].field`, 'repeats or lies under the field of another setting');
  return settings;
}

const escaped = (text) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

const headingItem = ({ file, section }) => ({ kind: 'line', path: file, name: section, pattern: new RegExp(`^## ${escaped(section)}[ \\t]*$`, 'm'), item: `${file}: text ${section}` });

/** The items of the kit that prove `setting`: those of its `held`, then the heading each of its clouds names. */
export const provedBy = ({ held, clouds = [] }) => [...held, ...clouds.map(headingItem)];
