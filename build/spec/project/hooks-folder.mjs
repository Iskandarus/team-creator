// The kit's hooks folder as a team folder: the kit installs `.githooks/` and a project may edit a kit file, so the role that holds `scripts/` writes it when no role does.

import { itemsOf } from '../../../setup/kit-check/profile/capabilities.mjs';
import { atProjectPaths } from '../../../setup/kit-check/profile/project/into.mjs';
import { readableProfile } from '../kit/kit.mjs';

export const HOOKS_FOLDER = '.githooks/';
const SCRIPTS_FOLDER = 'scripts/';

const touchesHooks = (folder) => typeof folder === 'string' && (folder.startsWith(HOOKS_FOLDER) || HOOKS_FOLDER.startsWith(folder));

const shipsHooks = (profile) => itemsOf(atProjectPaths(profile).capabilities.commitHooks).some(({ item }) => item === HOOKS_FOLDER);

/** `raw` with `.githooks/` added to the folders of the role that holds `scripts/` when no role covers it, and that role's name or null; a spec without such roles is left to validation, and one for a kit whose `profile`, by default the one the spec gives, names no such folder or does not fit stays as it is. */
export function withHooksFolder(raw, profile = readableProfile(raw)) {
  if (profile === null || !shipsHooks(profile)) return { spec: raw, role: null };
  const roles = raw?.roles;
  if (roles === null || typeof roles !== 'object' || Array.isArray(roles)) return { spec: raw, role: null };
  const entries = Object.entries(roles).filter(([, role]) => Array.isArray(role?.folders));
  if (entries.some(([, role]) => role.folders.some(touchesHooks))) return { spec: raw, role: null };
  const holder = entries.find(([, role]) => role.folders.includes(SCRIPTS_FOLDER));
  if (!holder) return { spec: raw, role: null };
  const [name, role] = holder;
  return { spec: { ...raw, roles: { ...roles, [name]: { ...role, folders: [...role.folders, HOOKS_FOLDER] } } }, role: name };
}
