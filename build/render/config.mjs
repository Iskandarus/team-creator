// The client kit's autopilot.config.json of a team, checked by the kit's own loader before it is written.

import { CONFIG_FILE, ConfigError, validConfig } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { shippedProfile } from '../../setup/kit-check/profile/shipped.mjs';
import { SPEC, SpecError } from '../spec/fields.mjs';
import { asWritten, withCloud } from '../spec/heavy-runs.mjs';
import { otherWritten } from '../spec/kit/other-settings.mjs';
import { withTiers } from '../spec/kit/role-tiers.mjs';
import { notStandard, withSettings } from '../spec/settings.mjs';
import { kitOf } from './kit/value.mjs';
import { uxAnswers } from './ux/settings.mjs';

/** The number a configuration is checked with while its board does not exist yet; the setup writes the real one. */
export const BOARD_TO_COME = 1;

/** The configuration with `number` as its board, for the kit's loader, which needs one. */
export const withBoard = (raw, number) => ({ ...raw, project: { ...raw.project, number } });

export const FORM_CHECK = { name: 'check-repo-form', run: ['node', 'scripts/check-repo-form.mjs'] };

/** What the loader is given for the answers a spec leaves out since its kit has no use for them; no file of the team holds it. */
const STAND_INS = { service: { urlVariable: 'SERVICE_URL', tokenVariable: 'SERVICE_TOKEN' }, worktrees: { folder: '../worktrees' } };

const KIT_EXEMPTIONS = [
  { rules: ['folder-size'], path: '.claude/agents/', reason: 'Claude Code reads the subagents of a project only from this one folder' },
  { rules: ['non-ascii'], path: 'scripts/autopilot/strings.ru.json', reason: 'the texts the autopilot kit sends the owner, kept in one data file so that none is typed into code' },
  { rules: ['file-length'], path: '.claude/autopilot-team.lock.json', reason: 'the team creator record holds the whole spec of the team in one file, which the creator writes and reads back' },
  { rules: ['file-length'], path: 'autopilot.config.json', reason: 'the kit configuration of the team, one JSON file the creator writes and the kit reads, longer than the ceiling on a large project' },
];

const CASES_EXEMPTION = { rules: ['folder-size'], path: 'docs/cases/', reason: 'one file of test cases per task, kept together whatever their number' };

function agents(inTeam) {
  const listed = { 'test-designer': 'Writes the test cases of an issue', fixer: 'Fixes what a review found' };
  for (const tester of inTeam) listed[tester.name] = tester.description;
  const names = inTeam.map(({ name }) => name);
  if (names.includes('qa-desktop') && names.includes('qa-mobile')) listed['qa-both'] = 'Both testers on one card';
  return listed;
}

const testerGroups = (inTeam) => Object.fromEntries(inTeam.map((tester) => [tester.group, { agent: tester.name, description: tester.description }]));

function owners(spec) {
  const listed = spec.roles.flatMap((role) => role.folders.map((prefix) => ({ prefix, owner: `the ${role.title}` })));
  return [...spec.form.owners, ...listed].sort((a, b) => b.prefix.length - a.prefix.length);
}

/** The security paths the kit is given: the ones with paths, by name and paths alone, since a privacy level is no field of its configuration. */
const securityWithPaths = (spec) => spec.securityPaths.filter(({ paths }) => paths.length > 0).map(({ name, paths }) => ({ name, paths }));

/** The form check the kit runs: the first line of its own it may run as written, else the default kit's, since the loader takes no configuration without one. */
const formCheckOf = ({ own, formChecks: [line] }) => (own.form || line === undefined ? FORM_CHECK : { name: 'kit-form-check', run: line.split(' ') });

function testCasesOf({ testCases }, { has }) {
  if (has.testers) return testCases;
  const { desktopPaths, ...rest } = testCases ?? {};
  return rest;
}

function refusal(message, { own }) {
  const prefix = `${CONFIG_FILE}: `;
  if (own.config) return `${SPEC}: the configuration it gives is refused by the kit: ${message}`;
  return `${SPEC}: ${message.startsWith(prefix) ? message.slice(prefix.length) : message}`;
}

/** The fields of this configuration the `kit` takes the UX answers of `spec` in, each with its answer; one the spec does not give is left out. */
function uxWritten({ ux }, { own, uxValues }) {
  if (!own.config) return {};
  const answers = uxAnswers(ux);
  return Object.fromEntries(uxValues.filter(({ answer }) => answers[answer] !== undefined).map(({ key, answer }) => [key, answers[answer]]));
}

/** The configuration of the default kit's loader for `spec`, as written and as that loader reads the owner's choice, which is checked before the cloud is switched on; it names nothing the `kit` lacks but what the loader requires. The answers on the settings only the kit's own description names, the UX answers in the fields it names, and the tier of a role in place of the model `modelFor` gives it on a kit that reads one, are written and never shown to the pinned loader, which does not know them. */
export function configOf(spec, kit = kitOf(shippedProfile()), { modelFor = ({ model }) => model } = {}) {
  const inTeam = kit.has.testers ? spec.testers : [];
  const raw = {
    repository: spec.project.repository,
    project: spec.project.board,
    service: spec.service ?? STAND_INS.service,
    secretVariables: spec.secretVariables,
    ...(spec.secretFiles.length === 0 ? {} : { secretFiles: spec.secretFiles }),
    roles: Object.fromEntries(spec.roles.map((role) => [role.name, { folders: role.folders, description: role.description, model: modelFor(role), review: role.review }])),
    agents: agents(inTeam),
    ...(inTeam.length === 0 ? {} : { testers: testerGroups(inTeam) }),
    decisionFiles: spec.decisionFiles,
    ...(securityWithPaths(spec).length === 0 ? {} : { securityPaths: securityWithPaths(spec) }),
    ...(kit.own.hooks ? { hooksPath: '.githooks' } : {}),
    checks: { form: formCheckOf(kit), always: spec.checks.always ?? [], areas: spec.checks.areas ?? [] },
    dependencies: spec.dependencies,
    testCases: testCasesOf(spec, kit),
    deviceCheck: spec.deviceCheck,
    worktrees: spec.worktrees === undefined ? STAND_INS.worktrees : spec.worktrees,
    ...(spec.qa === undefined || kit.lacks.testers ? {} : { qa: spec.qa }),
    form: {
      maxCodePoint: spec.form.maxCodePoint,
      maxFileLines: spec.form.maxFileLines,
      maxFilesPerFolder: spec.form.maxFilesPerFolder,
      docs: { folder: 'docs/', forbiddenExtensions: ['.html', '.css', '.js'], neverExempt: ['.js'] },
      exemptions: [...KIT_EXEMPTIONS, ...(kit.inIssues ? [] : [CASES_EXEMPTION]), ...spec.form.exemptions],
      owners: owners(spec),
      otherOwner: 'the author of the change',
    },
  };
  const based = withCloud(raw, spec);
  const answered = withSettings(based, spec.settings);
  try {
    const config = validConfig(answered.project.number === undefined ? withBoard(answered, BOARD_TO_COME) : answered);
    const written = asWritten(withSettings(based, notStandard(spec.settings, spec.kit, spec.ownValues)), spec);
    return { raw: withSettings(kit.readsTier ? withTiers(written, spec.roles) : written, { ...otherWritten(spec), ...uxWritten(spec, kit) }), config };
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    throw new SpecError(refusal(error.message, kit));
  }
}
