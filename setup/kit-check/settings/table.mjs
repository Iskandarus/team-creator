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
