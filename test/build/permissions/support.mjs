// The settings of a team rendered in memory, the entries every team on the default kit has, and the Bash entries of the deny list.

import { teamFiles } from '../../../build/render/files.mjs';

const DEFAULT_KIT = ['node scripts/form/check-commit-messages.mjs *', 'node scripts/check-repo-form.mjs *'];
const READS = ['git status *', 'git diff *', 'git log *', 'git show *', 'git rev-parse *', 'git merge-base *', 'git branch --show-current', 'git fetch *', 'git add *', 'git commit *'];

export const rule = (pattern) => `Bash(${pattern})`;

/** The allow list of a team on the default kit whose checks give `patterns`. */
export const allowWith = (patterns) => [...READS, ...DEFAULT_KIT, ...patterns].map(rule);

export const settingsFor = (spec, options = {}) => JSON.parse(teamFiles(spec, options).get('.claude/settings.json'));

export const permissionsFor = (spec, options) => settingsFor(spec, options).permissions;

const BEFORE = ['gh pr merge*', 'git push * main', 'git push * main *', 'git push *:main', 'git push *--force', 'git push *--force *', 'git push -f*', 'git reset --hard*', 'git clean *', 'git stash*', 'git branch -D *', 'rm -rf *'];

const ADDED = [
  ...['git push *:main *', 'git push *heads/main', 'git push *heads/main *', 'git push* -f*', 'git push* -uf*', 'git push * +*', 'git push* --m*', 'git push* --al*', 'git push* --b*'],
  ...['git -* push * main', 'git -* push * main *', 'git -* push *:main', 'git -* push *:main *', 'git -* push *heads/main', 'git -* push *heads/main *', 'git -* push *--force', 'git -* push *--force *'],
  ...['git -* push* -f*', 'git -* push* -uf*', 'git -* push * +*', 'git -* push* --m*', 'git -* push* --al*', 'git -* push* --b*'],
  ...['gh pr -* merge*', 'gh -* pr merge*', 'gh api */pulls/*/merge*', 'gh api *mergePullRequest*', 'gh api *enablePullRequestAutoMerge*', 'gh api *enqueuePullRequest*'],
];

/** The 41 Bash entries of the deny list, in the order of the contract. */
export const BASH_DENIED = [...BEFORE, ...ADDED].map(rule);
