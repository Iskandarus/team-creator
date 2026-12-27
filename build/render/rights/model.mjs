// The rights of every agent of a team, said as actions no client has a word in.

import { AUTHOR_TOOLS, TESTER_TOOLS } from '../../spec/team.mjs';
import { commandLine, inside, overlaps } from '../context.mjs';
import { checksInOrder } from '../permissions/left-out.mjs';

/** Every right an agent of a team can have. */
export const RIGHTS = ['write', 'change', 'run', 'reach', 'merge', 'push-main', 'force-push', 'read-secret'];

/** The agents every team has, with the tools their templates give them. */
const EVERY_TEAM = { 'test-designer': TESTER_TOOLS, reviewer: TESTER_TOOLS, fixer: AUTHOR_TOOLS };

const listOf = (value) => (Array.isArray(value) ? value : []);
const members = (value) => (Array.isArray(value) ? value : Object.entries(value ?? {}).map(([name, member]) => ({ name, ...member })));
const withSlash = (folder) => (folder.endsWith('/') ? folder : `${folder}/`);

const linesOf = (spec) => [...new Set(checksInOrder(spec).map(({ run }) => commandLine(run)))];

/** The part of `spec` whose checks and dependencies are of `folders`. */
const partOf = (spec, folders) => ({
  checks: { always: spec.checks?.always, areas: listOf(spec.checks?.areas).filter(({ paths }) => overlaps(listOf(paths), folders)) },
  dependencies: listOf(spec.dependencies).filter(({ files }) => overlaps(listOf(files), folders)),
});

function rolesOf(spec) {
  const roles = members(spec.roles).map(({ name, tools = AUTHOR_TOOLS, folders }) => ({ name, tools, folders: folders.map(withSlash) }));
  return roles.map(({ name, tools, folders }) => {
    const others = roles.filter((role) => role.name !== name).flatMap((role) => role.folders);
    return { name, tools, write: folders.map((folder) => ({ folder, except: others.filter((other) => inside(other, [folder])) })), run: linesOf(partOf(spec, folders)) };
  });
}

/** The agents of the team of `spec` on `kit`, each `{ name, tools, rights }`, the same for the owner's answers and for the spec `validSpec` reads from them; what each right is, and which of them limits an agent, is in docs/build/targets.md. */
export function rightsOf(spec, kit) {
  const roles = rolesOf(spec);
  const every = linesOf(spec);
  const files = listOf(spec.secretFiles);
  const ofTeam = {
    'test-designer': { write: [], run: [] },
    reviewer: { write: [], run: every },
    fixer: { write: roles.flatMap(({ write }) => write.map(({ folder }) => ({ folder, except: [] }))), run: every },
  };
  const testers = kit.has.testers ? members(spec.testers).map(({ name, tools = TESTER_TOOLS }) => ({ name, tools, write: [], run: 'any' })) : [];
  const agents = [...roles, ...Object.entries(EVERY_TEAM).map(([name, tools]) => ({ name, tools, ...ofTeam[name] })), ...testers];
  return agents.map(({ name, tools, write, run }) => {
    const change = tools.includes('Edit') || tools.includes('Write');
    return {
      name,
      tools,
      rights: {
        write: change ? write : [],
        change,
        run: tools.includes('Bash') ? run : [],
        reach: 'any',
        merge: 'never',
        'push-main': 'never',
        'force-push': 'never',
        ...(files.length === 0 ? {} : { 'read-secret': { value: 'never', files } }),
      },
    };
  });
}
