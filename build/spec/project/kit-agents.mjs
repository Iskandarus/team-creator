// The agent files a version of the kit ships as its own by its manifest, which no role or tester of a team may have.

import { SpecError } from '../fields.mjs';

const AGENTS = '.claude/agents/';

/** The paths under .claude/agents/ among `ships`, the files a version of the kit gives a project. */
export const shippedAgents = (ships = []) => ships.filter((path) => path.startsWith(AGENTS));

/** Stops before any write when a role or a tester of `spec`, as `validSpec` gives it, has an agent file that the kit at `version`, `{source, tag}`, ships as its own among `ships`. */
export function refuseShippedAgents(spec, ships, version) {
  const shipped = new Set(shippedAgents(ships).map((path) => path.toLowerCase()));
  const members = [...spec.roles.map(({ name }) => ['roles', name, 'role']), ...spec.testers.map(({ name }) => ['testers', name, 'tester'])];
  for (const [field, name, member] of members) {
    const path = `${AGENTS}${name}.md`;
    if (shipped.has(path.toLowerCase())) throw new SpecError(`team spec: ${field}.${name} has the agent file ${path}, which the kit at ${version.tag} of ${version.source} ships as its own; give the ${member} another name, and nothing was written.`);
  }
}
