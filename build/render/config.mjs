// The client kit's autopilot.config.json of a team, checked by the kit's own loader before it is written.

import { ConfigError, validConfig } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { SPEC, SpecError } from '../spec/fields.mjs';

/** The number a configuration is checked with while its board does not exist yet; the setup writes the real one. */
export const BOARD_TO_COME = 1;

/** The configuration with `number` as its board, for the kit's loader, which needs one. */
export const withBoard = (raw, number) => ({ ...raw, project: { ...raw.project, number } });

export const FORM_CHECK = { name: 'check-repo-form', run: ['node', 'scripts/check-repo-form.mjs'] };

const KIT_EXEMPTIONS = [
  { rules: ['folder-size'], path: '.claude/agents/', reason: 'Claude Code reads the subagents of a project only from this one folder' },
  { rules: ['non-ascii'], path: 'scripts/autopilot/strings.ru.json', reason: 'the texts the autopilot kit sends the owner, kept in one data file so that none is typed into code' },
  { rules: ['file-length'], path: '.claude/autopilot-team.lock.json', reason: 'the team creator record holds the whole spec of the team in one file, which the creator writes and reads back' },
  { rules: ['file-length'], path: 'autopilot.config.json', reason: 'the kit configuration of the team, one JSON file the creator writes and the kit reads, longer than the ceiling on a large project' },
];

function agents(spec) {
  const listed = { 'test-designer': 'Writes the test cases of an issue', fixer: 'Fixes what a review found' };
  for (const tester of spec.testers) listed[tester.name] = tester.description;
  const names = spec.testers.map(({ name }) => name);
  if (names.includes('qa-desktop') && names.includes('qa-mobile')) listed['qa-both'] = 'Both testers on one card';
  return listed;
}

const testerGroups = (spec) => Object.fromEntries(spec.testers.map((tester) => [tester.group, { agent: tester.name, description: tester.description }]));

function owners(spec) {
  const listed = spec.roles.flatMap((role) => role.folders.map((prefix) => ({ prefix, owner: `the ${role.title}` })));
  return [...spec.form.owners, ...listed].sort((a, b) => b.prefix.length - a.prefix.length);
}

const securityWithPaths = (spec) => spec.securityPaths.filter(({ paths }) => paths.length > 0);

export function configOf(spec) {
  const raw = {
    repository: spec.project.repository,
    project: spec.project.board,
    service: spec.service,
    secretVariables: spec.secretVariables,
    ...(spec.secretFiles.length === 0 ? {} : { secretFiles: spec.secretFiles }),
    roles: Object.fromEntries(spec.roles.map((role) => [role.name, { folders: role.folders, description: role.description, model: role.model, review: role.review }])),
    agents: agents(spec),
    ...(spec.testers.length === 0 ? {} : { testers: testerGroups(spec) }),
    decisionFiles: spec.decisionFiles,
    ...(securityWithPaths(spec).length === 0 ? {} : { securityPaths: securityWithPaths(spec) }),
    hooksPath: '.githooks',
    checks: { form: FORM_CHECK, always: spec.checks.always ?? [], areas: spec.checks.areas ?? [] },
    dependencies: spec.dependencies,
    testCases: spec.testCases,
    deviceCheck: spec.deviceCheck,
    worktrees: spec.worktrees,
    ...(spec.qa === undefined ? {} : { qa: spec.qa }),
    form: {
      maxCodePoint: spec.form.maxCodePoint,
      maxFileLines: spec.form.maxFileLines,
      maxFilesPerFolder: spec.form.maxFilesPerFolder,
      docs: { folder: 'docs/', forbiddenExtensions: ['.html', '.css', '.js'], neverExempt: ['.js'] },
      exemptions: [...KIT_EXEMPTIONS, ...spec.form.exemptions],
      owners: owners(spec),
      otherOwner: 'the author of the change',
    },
  };
  try {
    return { raw, config: validConfig(raw.project.number === undefined ? withBoard(raw, BOARD_TO_COME) : raw) };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    throw new SpecError(`${SPEC}: the configuration it gives is refused by the kit: ${error.message}`);
  }
}
