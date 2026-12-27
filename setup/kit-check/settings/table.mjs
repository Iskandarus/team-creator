// The settings of a kit's configuration the creator asks about, each with what the files of a kit hold when it has the setting.

const LOADER = 'scripts/autopilot/config/load.mjs';
const SKILL = 'scripts/autopilot/skill.mjs';

const read = (name) => ({ kind: 'command', path: LOADER, name });
const step = (name) => ({ kind: 'step', path: SKILL, name });

/** The settings in the order every answer lists them; `needs`, when one has it, is the capability it has no use without. */
export const KIT_SETTINGS = [
  { name: 'tasks.atOnce', items: [read('tasks'), step('tasks-at-once')], needs: 'worktrees' },
  { name: 'liftedBans', items: [read('liftedBans')], needs: 'longRuns' },
  { name: 'checks.runOn', items: [read('runOn')] },
  { name: 'checks.localLimitMinutes', items: [read('localLimitMinutes')] },
];

export const SETTING_NAMES = KIT_SETTINGS.map(({ name }) => name);

/** The files of a kit that show its settings, at their paths in a project. */
export const SETTING_FILES = [...new Set(KIT_SETTINGS.flatMap(({ items }) => items.map(({ path }) => path)))];

/** The fields of the configuration a team's own answers fill: a setting a kit describes on one of them, or on a field over or under one the creator asks about, is not asked. */
export const TEAM_FIELDS = ['repository', 'project', 'service', 'secretVariables', 'secretFiles', 'roles', 'agents', 'testers', 'decisionFiles', 'securityPaths', 'hooksPath', 'checks', 'dependencies', 'testCases', 'deviceCheck', 'worktrees', 'qa', 'form', 'remote'];

const overOrUnder = (field, other) => field === other || field.startsWith(`${other}.`) || other.startsWith(`${field}.`);

/** Whether the dotted `field` is one the team's own answers fill, a setting the creator asks about, or one over or under such a setting. */
export const isTakenField = (field) => TEAM_FIELDS.includes(field.split('.')[0]) || SETTING_NAMES.some((name) => overOrUnder(field, name));

/** Whether the dotted `field` of a kit's setting is one the team's own answers fill rather than one the owner is asked about. */
export const isTeamsField = (field) => !SETTING_NAMES.includes(field) && isTakenField(field);
