// The capabilities a kit profile describes, in the order of the table in references/kit-contract.md, and the ones no kit can lack.

export const CAPABILITIES = ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'];

export const CORE = ['start', 'tasks'];

/** The word a profile gives for a capability its kit has not. */
export const LACKS = 'lacks';

/** The items that prove `capability`, one `validProfile` read: its files, then those of its commands; none for a lacked one. */
export const itemsOf = (capability) => (capability === LACKS ? [] : [...capability.files, ...capability.commands.map(({ held }) => held)]);

/** Whether `word`, a kit's word for a task, makes its tasks GitHub issues. */
export const isIssue = (word) => /^issue$/i.test(word);
