// The UX profile of the team spec: whether the project has a UI and, for one that has it, its users, its three main scenarios, its platforms and the folders the UI is built in.

import { NAME, folder, list, object, oneOf, refuse, text } from '../fields.mjs';

const SCENARIOS = 3;
const ONE_LINE = /^[^\r\n]*\S[^\r\n]*$/;
const PROFILE = ['users', 'scenarios', 'platforms'];

const line = (value, field) => text(value, field, ONE_LINE).trim();

const partsOf = (path) => path.split('/').filter((part) => part !== '' && part !== '.');

const liesIn = (path, outer) => partsOf(outer).every((part, index) => partsOf(path)[index] === part);

/** The role among `roles` whose folder is the closest one `path` lies at or in; undefined when it lies in none. */
function roleAt(path, roles) {
  const holding = roles.flatMap((role) => role.folders.filter((owned) => liesIn(path, owned)).map((owned) => ({ role, depth: partsOf(owned).length })));
  return holding.sort((a, b) => b.depth - a.depth)[0]?.role;
}

/** The names of the roles that build the UI of a valid `spec`: those its `ux.folders` lie in, every role when it names none. */
export function uiAuthors({ roles, ux: { folders } }) {
  if (folders === undefined) return roles.map(({ name }) => name);
  const building = folders.map((path) => roleAt(path, roles));
  return roles.filter((role) => building.includes(role)).map(({ name }) => name);
}

const uiFolders = (value, roles) => [...new Set(list(value, 'ux.folders', (item, at) => {
  const path = folder(item, at);
  if (roleAt(path, roles) === undefined) refuse(at, 'lies in no folder of a role');
  return path;
}))];

function profile(value, roles) {
  object(value, 'ux', [...PROFILE, 'folders'], PROFILE);
  const users = list(value.users, 'ux.users', line);
  const scenarios = list(value.scenarios, 'ux.scenarios', line, { empty: true });
  if (scenarios.length !== SCENARIOS) refuse('ux.scenarios', `must hold exactly ${SCENARIOS} scenarios`);
  const platforms = list(value.platforms, 'ux.platforms', (item, at) => text(item, at, NAME, 'is not a lowercase name'));
  return { users, scenarios, platforms: [...new Set(platforms)], ...(value.folders === undefined ? {} : { folders: uiFolders(value.folders, roles) }) };
}

/** The `ui` and `ux` fields of the spec `raw`, each only when it gives it; a UI and no profile, a profile and no UI, or a folder of the UI in none of `roles`, is refused. */
export function uxOf(raw, roles) {
  const ui = raw.ui === undefined ? undefined : oneOf(raw.ui, 'ui', [true, false]);
  if (ui !== true && raw.ux !== undefined) refuse('ux', 'is only for a project with a UI: set ui to true');
  if (ui === true && raw.ux === undefined) refuse('ux', `is missing: a project with a UI holds its users, ${SCENARIOS} main scenarios and platforms`);
  return { ...(ui === undefined ? {} : { ui }), ...(ui ? { ux: profile(raw.ux, roles) } : {}) };
}
