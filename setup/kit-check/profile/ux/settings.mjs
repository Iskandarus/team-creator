// The fields of its configuration a kit takes the UX folders, the profile and the learned rules of a project in, `capabilities.uxRules.settings` of its profile, and the refusals of one that has no configuration to go into or that another field of it holds.

import { OWN_FIELDS, UX_RULES, itemsOf } from '../capabilities.mjs';
import { DEFAULT_LOADER, isKey, under } from '../config-file.mjs';

const FIELD = `capabilities.${UX_RULES}.settings`;
const REPEATED = 'repeats or lies under another field of the configuration';

/** The `settings` of UX rules, `value`, each a dotted name by the word for what goes there; `refuse(field, problem)` and `object(value, field, required, optional)` are the profile reader's own. */
export function settingsOf(value, { refuse, object }) {
  object(value, FIELD, [], OWN_FIELDS[`${UX_RULES}.settings`]);
  const names = OWN_FIELDS[`${UX_RULES}.settings`].filter((name) => Object.hasOwn(value, name));
  for (const [index, name] of names.entries()) {
    if (!isKey(value[name])) refuse(`${FIELD}.${name}`, 'is not a dotted name');
    if (names.slice(0, index).some((earlier) => under(value[name], value[earlier]))) refuse(`${FIELD}.${name}`, REPEATED);
  }
  return Object.fromEntries(names.map((name) => [name, value[name]]));
}

/** Refuses the first setting of the UX rules of `capabilities` that is, holds or lies under one of `fields`, dotted names of the kit's configuration. */
export function refuseRepeated({ [UX_RULES]: rules }, fields, refuse) {
  const [name] = Object.entries(rules?.settings ?? {}).find(([, field]) => fields.some((other) => under(field, other))) ?? [];
  if (name !== undefined) refuse(`${FIELD}.${name}`, REPEATED);
}

/** Refuses the settings of the UX rules of `capabilities`, read at their paths in the project, on a kit with neither the default loader nor a configuration file of its own, or on a field that file takes an answer in. */
export function refuseNoPlace(capabilities, refuse) {
  const { config, [UX_RULES]: rules } = capabilities;
  if (Object.keys(rules?.settings ?? {}).length === 0) return;
  if (config.file === undefined && !itemsOf(config).some(({ item }) => item === DEFAULT_LOADER)) refuse(FIELD, 'has no configuration to go into');
  refuseRepeated(capabilities, (config.file?.values ?? []).map(({ key }) => key), refuse);
}
