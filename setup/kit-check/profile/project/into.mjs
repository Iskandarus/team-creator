// The folder of the project a kit installed by `copy` is copied into, `install.into` of its profile, and the path in the project of each item of the kit.

import { FIELDS, LACKS, UX_RULES } from '../capabilities.mjs';
import { isGitFolder } from '../items.mjs';
import { isDevice, onTeamPlace } from './places.mjs';

const PART = String.raw`\.?[A-Za-z0-9_](?:[A-Za-z0-9._-]*[A-Za-z0-9_-])?`;
const FOLDER = new RegExp(`^(?:${PART}/)+$`);
const LONGEST = 200;

/** Whether `value` names one plain folder on every file system: parts of letters, digits, dots, dashes and underscores, none ending in a dot and none git's own or a device, with a slash at its end. */
const isPlainFolder = (value) => typeof value === 'string' && value.length <= LONGEST && FOLDER.test(value) && !value.split('/').some((part) => isGitFolder(part) || isDevice(part));

/** The `install.into` of a profile, `value`, for the items `files` of its `install.files`, as `{from, to}`; `refuse(field, problem)` and `object(value, field, required)` are the profile reader's own. */
export function intoOf(value, files, { refuse, object }) {
  object(value, 'install.into', ...FIELDS.into);
  if (!isPlainFolder(value.from)) refuse('install.into.from', 'must be a plain folder inside the kit');
  if (!isPlainFolder(value.to)) refuse('install.into.to', 'must be a plain folder inside the project');
  if (onTeamPlace(value.to)) refuse('install.into.to', 'lies where the team keeps its own files');
  const index = files.findIndex(({ path }) => !path.startsWith(value.from));
  if (index !== -1) refuse(`install.files[${index}]`, 'does not lie in install.into.from');
  return { from: value.from, to: value.to };
}

/** The path in the project of the kit's `path`: under `into.to` for one that lies in `into.from`, else the same. */
export const projectPath = (into, path) => (into !== undefined && path.startsWith(into.from) ? `${into.to}${path.slice(into.from.length)}` : path);

/** The path in the kit's tree of the project's `path`: under `into.from` for one that lies in `into.to`, else the same. */
export const kitPath = (into, path) => (into !== undefined && path.startsWith(into.to) ? `${into.from}${path.slice(into.to.length)}` : path);

function placed(into, item) {
  const path = projectPath(into, item.path);
  return path === item.path ? item : { ...item, path, item: `${path}${item.item.slice(item.path.length)}` };
}

function placedCapability(into, capability) {
  if (capability === LACKS) return LACKS;
  const roleTier = capability.roleTier === undefined ? {} : { roleTier: placed(into, capability.roleTier) };
  return { ...capability, ...roleTier, files: capability.files.map((item) => placed(into, item)), commands: capability.commands.map((command) => ({ ...command, held: placed(into, command.held) })) };
}

const placedEach = (into, items) => Object.fromEntries(Object.entries(items).map(([name, item]) => [name, placed(into, item)]));

const placedRules = (into, rules) => ({ ...rules, skill: placed(into, rules.skill), parts: placedEach(into, rules.parts), platforms: placedEach(into, rules.platforms ?? {}) });

/** `profile`, as `validProfile` reads it, with the items of its capabilities, its parts beyond and its `install.files` at their paths in the project and no `install.into`; the same profile when it names none. */
export function atProjectPaths(profile) {
  const { into, ...install } = profile.install;
  if (into === undefined) return profile;
  return {
    ...profile,
    install: { ...install, files: install.files.map((item) => placed(into, item)) },
    capabilities: Object.fromEntries(Object.entries(profile.capabilities).map(([key, capability]) => [key, key === UX_RULES ? placedRules(into, capability) : placedCapability(into, capability)])),
    beyond: (profile.beyond ?? []).map((part) => ({ ...part, held: placed(into, part.held) })),
  };
}
