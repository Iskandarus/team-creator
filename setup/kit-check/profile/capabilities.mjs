// The capabilities a kit profile describes, in the order of the table in references/kit-contract.md, and the ones no kit can lack.

export const CAPABILITIES = ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'];

export const CORE = ['start', 'tasks'];

/** The word a profile gives for a capability its kit has not. */
export const LACKS = 'lacks';
