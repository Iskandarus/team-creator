// The configuration file of a kit's own that a profile names under `capabilities.config.file`: where it is, its format, the kit's starting text and which answer of the spec each key takes.

import { FIELDS } from './capabilities.mjs';
import { readItem } from './items.mjs';

/** The answers of a team spec a key of a kit's configuration may take. */
const ANSWERS = ['project.name', 'project.repository', 'owner.language', 'board.owner', 'board.number', 'form.maxCodePoint', 'form.maxFileLines', 'form.maxFilesPerFolder', 'worktrees.folder', 'roles', 'checks'];

const FORMATS = ['json', 'toml'];

/** The loader of the default kit, which reads `autopilot.config.json` and no file of another kit. */
export const DEFAULT_LOADER = 'scripts/autopilot/config/load.mjs';

const KEY_PART = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const MOST_PARTS = 5;

/** The folders another tool or the team reads, at any depth of a project, where a kit's configuration may not go. */
const NOT_THE_KITS = ['.claude', '.github', '.githooks', '.husky', '.vscode', '.idea', '.cursor', '.devcontainer', '.cargo', '.config', '.codex', '.gemini', '.gitlab', '.circleci', '.zed', '.kiro', '.continue', '.windsurf', 'node_modules', 'docs'];

const FIELD = 'capabilities.config.file';

/** Whether `key` is a dotted name of a configuration, no part of it a name every object of JavaScript answers to. */
export const isKey = (key) => typeof key === 'string' && key.split('.').length <= MOST_PARTS && key.split('.').every((part) => KEY_PART.test(part) && !(part in Object.prototype));

/** Whether one of two dotted names is the other or lies under it. */
export const under = (key, other) => key === other || key.startsWith(`${other}.`) || other.startsWith(`${key}.`);

function isKitsPath(path, format) {
  const read = readItem(path);
  if (read.problem || read.kind !== 'file' || !path.endsWith(`.${format}`)) return false;
  const parts = path.split('/');
  return parts.length > 1 && !parts.slice(0, -1).some((folder) => NOT_THE_KITS.includes(folder.toLowerCase()));
}

function from(value, refuse) {
  const read = readItem(value);
  if (read.problem) refuse(`${FIELD}.from`, read.problem);
  if (read.kind !== 'file') refuse(`${FIELD}.from`, 'must be a plain file of the kit');
  return value;
}

function values(list, refuse, object) {
  if (!Array.isArray(list)) refuse(`${FIELD}.values`, 'must be a list');
  const keys = [];
  return list.map((entry, index) => {
    const field = `${FIELD}.values[${index}]`;
    object(entry, field, ...FIELDS.configValue);
    if (!isKey(entry.key)) refuse(`${field}.key`, 'is not a dotted name');
    if (!ANSWERS.includes(entry.answer)) refuse(`${field}.answer`, 'is not an answer the creator has');
    if (keys.some((key) => under(entry.key, key))) refuse(`${field}.key`, 'repeats or lies under another key');
    keys.push(entry.key);
    return { key: entry.key, answer: entry.answer };
  });
}

/** The `file` of a `config` capability as `{path, format, from?, values}`, `items` being what that capability names; `refuse(field, problem)` and `object(value, field, required, optional)` are the profile reader's own. */
export function configFile(value, items, { refuse, object }) {
  object(value, FIELD, ...FIELDS.configFile);
  if (items.some(({ path }) => path === DEFAULT_LOADER)) refuse(FIELD, 'is not for the loader of the default kit, which reads autopilot.config.json');
  if (!FORMATS.includes(value.format)) refuse(`${FIELD}.format`, `must be one of ${FORMATS.join(', ')}`);
  if (!isKitsPath(value.path, value.format)) refuse(`${FIELD}.path`, "must be a .json or .toml file in a folder of the kit's own");
  return {
    path: value.path,
    format: value.format,
    ...(Object.hasOwn(value, 'from') ? { from: from(value.from, refuse) } : {}),
    values: values(value.values, refuse, object),
  };
}
