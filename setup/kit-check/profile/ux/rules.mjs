// The UX rules a kit ships as a skill, `capabilities.uxRules` of its profile: the skill file and the file of each part, the file that says how a platform is checked and the fields of the configuration its settings go to; the paths go into the files of a team and so hold nothing but plain characters.

import { NAME } from '../../../../build/spec/fields.mjs';
import { LACKS, OWN_FIELDS, UX_RULES } from '../capabilities.mjs';
import { readItem } from '../items.mjs';
import { settingsOf } from './settings.mjs';

const FIELD = `capabilities.${UX_RULES}`;
const LONGEST = 200;
const PLAIN = /^[A-Za-z0-9._/-]+$/;
const SKILL = /(?:^|\/)([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\/SKILL\.md$/;
const LONGEST_NAME = 64;
const YAML_WORDS = ['true', 'false', 'yes', 'no', 'on', 'off', 'y', 'n', 'null'];

const SKILL_PROBLEM = 'must be the SKILL.md of a folder with a lowercase name';
const PART_PROBLEM = 'must be a plain file of the kit, its path of letters, digits, dots, dashes and underscores';
const PLATFORM_PROBLEM = 'must be a plain file of the kit';

/** The name of the skill whose file is `path`, the one of its folder; undefined when that is no name of a skill. */
export function skillName(path) {
  const [, name] = SKILL.exec(path) ?? [];
  return name === undefined || name.length > LONGEST_NAME || YAML_WORDS.includes(name) ? undefined : name;
}

function plainFile(value, field, problem, refuse) {
  const read = readItem(value);
  if (read.kind !== 'file' || !PLAIN.test(value) || value.length > LONGEST) refuse(field, problem);
  return read;
}

/** The file of the kit that says how each platform is checked, by the lowercase name of the platform. */
function platformsOf(value, refuse) {
  const field = `${FIELD}.platforms`;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) refuse(field, 'must be an object');
  if (!Object.keys(value).every((name) => NAME.test(name))) refuse(field, 'holds a platform that is not a lowercase name');
  return Object.fromEntries(Object.entries(value).map(([name, path]) => {
    if (readItem(path).kind !== 'file') refuse(`${field}.${name}`, PLATFORM_PROBLEM);
    return [name, plainFile(path, `${field}.${name}`, PART_PROBLEM, refuse)];
  }));
}

/** The `uxRules` of `capabilities`, raw, as `{skill, parts, platforms, settings}` with their items read and an empty object for what they do not give, or undefined when they declare none; `refuse(field, problem)` and `object(value, field, required, optional)` are the profile reader's own. */
export function uxRulesOf({ [UX_RULES]: value }, { refuse, object }) {
  if (value === undefined || value === LACKS) return undefined;
  object(value, FIELD, ['skill'], OWN_FIELDS[UX_RULES]);
  const skill = plainFile(value.skill, `${FIELD}.skill`, SKILL_PROBLEM, refuse);
  if (skillName(skill.path) === undefined) refuse(`${FIELD}.skill`, SKILL_PROBLEM);
  const parts = object(value.parts === undefined ? {} : value.parts, `${FIELD}.parts`, [], OWN_FIELDS[`${UX_RULES}.parts`]);
  return {
    skill,
    parts: Object.fromEntries(Object.entries(parts).map(([name, path]) => [name, plainFile(path, `${FIELD}.parts.${name}`, PART_PROBLEM, refuse)])),
    platforms: platformsOf(value.platforms === undefined ? {} : value.platforms, refuse),
    settings: settingsOf(value.settings === undefined ? {} : value.settings, { refuse, object }),
  };
}
