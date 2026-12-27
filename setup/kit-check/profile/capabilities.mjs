// The capabilities a kit profile describes, in the order of the table in references/kit-contract.md, the ones no kit can lack, and the fields of the objects of a profile.

export const CAPABILITIES = ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'];

export const CORE = ['start', 'tasks'];

/** The capability of the UX rules a kit ships, of a form of its own: had when it is declared and never named as lacked. */
export const UX_RULES = 'uxRules';

/** The fields of each object of a profile below its top, the required ones and then the optional. */
export const FIELDS = {
  install: [['way'], ['run', 'files', 'seeds', 'outside', 'into']],
  into: [['from', 'to'], []],
  capability: [[], ['commands', 'files', 'words']],
  command: [['run', 'held'], []],
  configFile: [['path', 'format', 'values'], ['from']],
  configValue: [['key', 'answer'], []],
  beyond: [['name', 'sentence', 'run', 'held'], []],
};

/** The fields one capability has that the others have not, by its place under `capabilities`. */
export const OWN_FIELDS = { config: ['file', 'roleTier'], tasks: ['entry'], [UX_RULES]: ['skill', 'parts', 'platforms', 'settings'], [`${UX_RULES}.parts`]: ['cases', 'code', 'review', 'test'], [`${UX_RULES}.settings`]: ['folders', 'profile', 'rules'] };

/** The word a profile gives for a capability its kit has not. */
export const LACKS = 'lacks';

/** The capabilities `validProfile` read that the kit has, those with commands and files alone, so without the UX rules. */
export const hadOf = (capabilities) => CAPABILITIES.map((key) => capabilities[key]).filter((capability) => capability !== LACKS);

/** The items that prove `capability`, one `validProfile` read: its files, those of its commands, then the one that shows its loader reads the tier of a role; none for a lacked one. */
export const itemsOf = (capability) => (capability === LACKS ? [] : [...capability.files, ...capability.commands.map(({ held }) => held), ...(capability.roleTier === undefined ? [] : [capability.roleTier])]);

/** The capabilities `validProfile` read that name items, each as `{key, items}`, the UX rules last and only when the kit declares them. */
export function itemsByKey(capabilities) {
  const rules = capabilities[UX_RULES];
  return [...CAPABILITIES.map((key) => ({ key, items: itemsOf(capabilities[key]) })), ...(rules === undefined ? [] : [{ key: UX_RULES, items: [rules.skill, ...Object.values(rules.parts), ...Object.values(rules.platforms)] }])];
}

/** Whether `word`, a kit's word for a task, makes its tasks GitHub issues. */
export const isIssue = (word) => /^issue$/i.test(word);
