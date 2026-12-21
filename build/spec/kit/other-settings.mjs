// The settings a kit's own description names that the creator has no field for: how the spec gives the answers, their check against the description before any write, what the configuration names of them, and the lines of the pull request.

import { isDeepStrictEqual } from 'node:util';
import { isKey } from '../../../setup/kit-check/profile/config-file.mjs';
import { refuseInstalledLacks, refuseLacked } from '../../../setup/kit-check/named.mjs';
import { describedNotInstalled } from '../../../setup/kit-check/settings/held.mjs';
import { SETTING_NAMES } from '../../../setup/kit-check/settings/table.mjs';
import { refuse } from '../fields.mjs';

const FIELD = 'otherSettings';
const CONFIG = 'autopilot.config.json';

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

const shown = (value) => `\`${JSON.stringify(value)}\``;

/** The answers of a raw spec on the settings its kit's description names, by their dotted field; a setting the spec gives by a field of its own is refused. */
export function otherSettingsOf(value = {}) {
  if (!isPlainObject(value)) refuse(FIELD, 'must be an object');
  for (const field of Object.keys(value)) {
    if (!isKey(field)) refuse(FIELD, 'has a field that is not a dotted name');
    if (SETTING_NAMES.includes(field)) refuse(`${FIELD}.${field}`, `has a field of its own: ${field.split('.')[0]}`);
  }
  return value;
}

/** What is wrong with `value` as an answer on `setting` of a description, or undefined when it fits: it is the value of a choice or fits the kind. */
function problemOf({ kind, whole, above, choices }, value) {
  if (choices.some((choice) => isDeepStrictEqual(choice.value, value))) return undefined;
  if (kind === 'oneOf') return "is not one of the kit's choices";
  if (kind === 'yesNo') return 'must be true or false';
  const fits = typeof value === 'number' && Number.isFinite(value) && (whole !== true || Number.isInteger(value)) && (above === undefined || value > above);
  return fits ? undefined : `must be ${whole === true ? 'a whole number' : 'a number'}${above === undefined ? '' : ` above ${above}`}`;
}

/** The fields of the answers a raw spec, such as the one of the creator's record, gives on its kit's own settings. */
export const answeredFields = (spec) => (isPlainObject(spec?.otherSettings) ? Object.keys(spec.otherSettings) : []);

/** Stops with a SpecError, before any write, when an answer of `spec` names a setting its kit, `read` as readKitOf gives it, does not describe, or one the version lacks of `had`, the fields the team on main answered; a value that does not fit its setting, and a setting the kit installed in the project at `root` lacks, stop it too. */
export function refuseOtherSettings(spec, read, root, had = []) {
  const described = read.settings ?? [];
  const given = Object.entries(spec.otherSettings);
  const settingOf = (field) => described.find((setting) => setting.field === field);
  refuseLacked(read.version === undefined ? spec.kit : { source: read.version.source, ref: read.version.tag }, given.map(([field]) => field).filter((field) => had.includes(field) && settingOf(field) === undefined));
  for (const [field, value] of given) {
    const setting = settingOf(field);
    if (setting === undefined) refuse(`${FIELD}.${field}`, 'is not a setting the kit describes');
    const problem = problemOf(setting, value);
    if (problem !== undefined) refuse(`${FIELD}.${field}`, problem);
  }
  refuseInstalledLacks(describedNotInstalled(given.map(([field]) => settingOf(field)), root));
}

/** The answers of `spec` its configuration names: those not known to be the value the kit takes without them. */
export const otherWritten = ({ otherSettings, ownValues }) => Object.fromEntries(Object.entries(otherSettings).filter(([field, value]) => ownValues === undefined || !isDeepStrictEqual(value, ownValues[field])));

const valueIn = (config, field) => field.split('.').reduce((held, key) => (isPlainObject(held) && Object.hasOwn(held, key) ? held[key] : undefined), config);

/** The fields of the answers of `spec` not in force under the project's own configuration `config`, all of them when it is none. */
export const otherNotInForce = ({ otherSettings = {}, ownValues }, config) => Object.entries(otherSettings).filter(([field, value]) => config === null || !isDeepStrictEqual(valueIn(config, field) ?? ownValues?.[field], value)).map(([field]) => field);

function lineOf(field, value, standard) {
  if (isDeepStrictEqual(value, standard)) return `- \`${field}\`: ${shown(value)}, the kit's own value, so \`${CONFIG}\` names none.`;
  return `- \`${field}\`: ${shown(value)} (\`${CONFIG}\`)${standard === undefined ? '' : `; the kit's own value is ${shown(standard)}`}.`;
}

/** The pull request's words on the answers of the raw `spec` after `build`: `left`, each not applied as `<field>: <value>`, and `inForce`, a line for each of the others. */
export function otherLines(spec, build) {
  const given = isPlainObject(spec?.otherSettings) ? Object.entries(spec.otherSettings) : [];
  const isLeft = ([field]) => build?.settingsNotApplied?.includes(field) === true;
  return {
    left: given.filter(isLeft).map(([field, value]) => `${field}: ${JSON.stringify(value)}`),
    inForce: given.filter((answer) => !isLeft(answer)).map(([field, value]) => lineOf(field, value, build?.kitOwnValues?.[field])),
  };
}

function without(config, [key, ...rest]) {
  if (!isPlainObject(config) || !Object.hasOwn(config, key)) return config;
  const inner = rest.length === 0 ? undefined : without(config[key], rest);
  if (rest.length > 0 && inner === config[key]) return config;
  const emptied = inner === undefined || (isPlainObject(inner) && Object.keys(inner).length === 0);
  return Object.fromEntries(Object.entries(config).flatMap(([name, part]) => (name !== key ? [[name, part]] : emptied ? [] : [[name, inner]])));
}

/** `config` without the dotted `fields`, a part they leave empty taken out too, as the creator's pinned loader reads it; the same object when it holds none of them. */
export const withoutFields = (config, fields) => fields.reduce((held, field) => without(held, field.split('.')), config);
