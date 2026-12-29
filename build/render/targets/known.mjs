// The names of the build targets the creator knows and what each declares; it imports nothing, so a reader of the spec takes no target with it.

/** The privacy levels of a project, the weakest first. */
export const PRIVACY_LEVELS = ['open', 'noTraining', 'noStoring', 'localOnly'];

/** The target a team is built for when its spec names none. */
export const CLAUDE_CODE = 'claude-code';

/** What each target holds: the privacy level of a project, raised levels and the budget, the fixed level of its provider, null when the owner states it, and in `sendsCodeTo` the company its code goes to. */
export const KNOWN_TARGETS = { [CLAUDE_CODE]: { privacy: false, raised: false, budget: false, providerLevel: null, sendsCodeTo: 'Anthropic' } };
