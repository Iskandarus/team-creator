// Takes out of a kit's own description what this creator does not know, and names each part by its place in the file, so a newer description still describes its kit to an older creator.

import { CAPABILITIES, CORE, FIELDS, LACKS, OWN_FIELDS, UX_RULES } from '../capabilities.mjs';
import { PLAIN_NAME, at } from '../format.mjs';
import { hasUnknownForm } from '../items.mjs';
import { NAME } from '../../../../build/spec/fields.mjs';
import { SETTING_FIELDS, isUnknownKind } from './settings.mjs';

/** The fields of a description, the required ones and then the optional. */
export const DESCRIPTION_FIELDS = [['install', 'capabilities'], ['settings', 'beyond', 'state', 'marks']];

/** What stands for an unknown field whose name is not a plain word, which is never repeated. */
export const UNNAMED = '?';

const LEFT_OUT = Symbol('left out');

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The part of the description `raw` this creator knows, as `{known, leftOut, placeOf}`: the places left out, and the reader of a place in `known` as its place in the file. */
export function knownPart(raw) {
  const leftOut = new Set();
  const kept = new Map();

  const leave = (field) => {
    leftOut.add(field);
    return LEFT_OUT;
  };

  function fields(value, field, names, each = {}) {
    if (!isObject(value)) return value;
    const known = names.flat();
    Object.keys(value).filter((key) => !known.includes(key)).forEach((key) => leave(at(field, PLAIN_NAME.test(key) ? key : UNNAMED)));
    const read = known.filter((key) => Object.hasOwn(value, key)).map((key) => [key, each[key] ? each[key](value[key], at(field, key)) : value[key]]);
    return Object.fromEntries(read.filter(([, part]) => part !== LEFT_OUT));
  }

  const entries = (each) => (value, field) => {
    if (!Array.isArray(value)) return value;
    const read = value.map((entry, index) => ({ index, entry: each(entry, `${field}[${index}]`) })).filter(({ entry }) => entry !== LEFT_OUT);
    kept.set(field, read.map(({ index }) => index));
    return read.map(({ entry }) => entry);
  };

  const plain = (names) => (value, field) => fields(value, field, names);

  const provedItem = (value, field) => (hasUnknownForm(value) ? leave(field) : value);

  const items = entries(provedItem);

  const proved = (names) => entries((value, field) => (isObject(value) && hasUnknownForm(value.held) ? leave(field) : fields(value, field, names)));

  const configFile = (value, field) => fields(value, field, FIELDS.configFile, { values: entries(plain(FIELDS.configValue)) });

  function capability(value, field, key) {
    if (!isObject(value)) return value;
    const before = leftOut.size;
    const read = fields(value, field, [...FIELDS.capability, OWN_FIELDS[key] ?? []], { commands: proved(FIELDS.command), files: items, file: configFile, roleTier: provedItem });
    const emptied = leftOut.size > before && holdsEntry(value) && !holdsEntry(read);
    return emptied && !CORE.includes(key) ? LACKS : read;
  }

  function uxRules(value, field) {
    if (!isObject(value)) return value;
    if (hasUnknownForm(value.skill)) return leave(field);
    const names = OWN_FIELDS[`${UX_RULES}.parts`];
    const provedParts = (named) => Object.fromEntries(named.map((name) => [name, provedItem]));
    return fields(value, field, OWN_FIELDS[UX_RULES], {
      parts: (parts, place) => fields(parts, place, names, provedParts(names)),
      platforms: (platforms, place) => (isObject(platforms) ? fields(platforms, place, Object.keys(platforms), provedParts(Object.keys(platforms).filter((name) => NAME.test(name)))) : platforms),
      settings: plain(OWN_FIELDS[`${UX_RULES}.settings`]),
    });
  }

  function capabilities(value, field) {
    if (!isObject(value)) return value;
    const each = Object.fromEntries(CAPABILITIES.map((key) => [key, (part, place) => capability(part, place, key)]));
    const read = fields(value, field, [CAPABILITIES, UX_RULES], { ...each, [UX_RULES]: uxRules });
    const absent = CAPABILITIES.filter((key) => !CORE.includes(key) && !Object.hasOwn(read, key));
    return { ...read, ...Object.fromEntries(absent.map((key) => [key, LACKS])) };
  }

  function setting(value, field) {
    if (!isObject(value)) return value;
    if (isUnknownKind(value.kind) || (Array.isArray(value.held) && value.held.some(hasUnknownForm))) return leave(field);
    return fields(value, field, SETTING_FIELDS.setting, { choices: entries(plain(SETTING_FIELDS.choice)), clouds: entries(plain(SETTING_FIELDS.cloud)) });
  }

  const install = (value, field) => fields(value, field, FIELDS.install, { files: items, seeds: items, into: plain(FIELDS.into) });

  const known = fields(raw, '', DESCRIPTION_FIELDS, { install, capabilities, settings: entries(setting), beyond: proved(FIELDS.beyond) });

  const placeOf = (field) => field.split(/\[(\d+)\]/).reduce((place, part, position) => (position % 2 === 0 ? `${place}${part}` : `${place}[${kept.get(place)?.[part] ?? part}]`), '');

  return { known, leftOut: [...leftOut], placeOf };
}

const holdsEntry = ({ commands, files }) => [commands, files].some((entries) => Array.isArray(entries) && entries.length > 0);
