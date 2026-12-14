// The settings of a team rendered in memory, and the entries every team on the default kit has.

import { teamFiles } from '../../../build/render/files.mjs';

const DEFAULT_KIT = ['node scripts/form/check-commit-messages.mjs *', 'node scripts/check-repo-form.mjs *'];
const READS = ['git status *', 'git diff *', 'git log *', 'git show *', 'git rev-parse *', 'git merge-base *', 'git branch --show-current', 'git fetch *', 'git add *', 'git commit *'];

export const rule = (pattern) => `Bash(${pattern})`;

/** The allow list of a team on the default kit whose checks give `patterns`. */
export const allowWith = (patterns) => [...READS, ...DEFAULT_KIT, ...patterns].map(rule);

export const settingsFor = (spec, options = {}) => JSON.parse(teamFiles(spec, options).get('.claude/settings.json'));

export const permissionsFor = (spec, options) => settingsFor(spec, options).permissions;
