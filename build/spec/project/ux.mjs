// The UX profile of the team spec: whether the project has a UI and, for one that has it, its users, its three main scenarios and its platforms.

import { NAME, list, object, oneOf, refuse, text } from '../fields.mjs';

const SCENARIOS = 3;
const ONE_LINE = /^[^\r\n]*\S[^\r\n]*$/;
const PROFILE = ['users', 'scenarios', 'platforms'];

const line = (value, field) => text(value, field, ONE_LINE).trim();

function profile(value) {
  object(value, 'ux', PROFILE, PROFILE);
  const users = list(value.users, 'ux.users', line);
  const scenarios = list(value.scenarios, 'ux.scenarios', line, { empty: true });
  if (scenarios.length !== SCENARIOS) refuse('ux.scenarios', `must hold exactly ${SCENARIOS} scenarios`);
  const platforms = list(value.platforms, 'ux.platforms', (item, at) => text(item, at, NAME, 'is not a lowercase name'));
  return { users, scenarios, platforms: [...new Set(platforms)] };
}

/** The `ui` and `ux` fields of the spec `raw`, each only when it gives it; a UI and no profile, or a profile and no UI, is refused. */
export function uxOf(raw) {
  const ui = raw.ui === undefined ? undefined : oneOf(raw.ui, 'ui', [true, false]);
  if (ui !== true && raw.ux !== undefined) refuse('ux', 'is only for a project with a UI: set ui to true');
  if (ui === true && raw.ux === undefined) refuse('ux', `is missing: a project with a UI holds its users, ${SCENARIOS} main scenarios and platforms`);
  return { ...(ui === undefined ? {} : { ui }), ...(ui ? { ux: profile(raw.ux) } : {}) };
}
