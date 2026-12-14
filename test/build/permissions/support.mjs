// The settings of a team rendered in memory, the entries every team on the default kit has, the deny list of the contract, and the command lines it stops and leaves.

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

/** The 41 patterns a team may not type, in the order of the contract. */
export const BASH_PATTERNS = [...BEFORE, ...ADDED];

const REMOVALS = [
  ...['Remove-Item* -r* -fo*', 'Remove-Item* -fo* -r*', 'rm* -r* -fo*', 'rm* -fo* -r*', 'ri* -r* -fo*', 'ri* -fo* -r*', 'del* -r* -fo*', 'del* -fo* -r*'],
  ...['erase* -r* -fo*', 'erase* -fo* -r*', 'rd* -r* -fo*', 'rd* -fo* -r*', 'rmdir* -r* -fo*', 'rmdir* -fo* -r*'],
];

/** The whole deny list of a built team, in the order of the contract. */
export const DENIED = [...BASH_PATTERNS.map(rule), ...[...BASH_PATTERNS, ...REMOVALS].map((pattern) => `PowerShell(${pattern})`), 'mcp__github__merge_pull_request', 'mcp__*__merge_pull_request'];

const mutation = (name) => `gh api graphql -f query='mutation { ${name}(input: {pullRequestId: "x"}) { clientMutationId } }'`;

/** The lines of TC-settings-gaps-02: a force push, a push to `main` or a merge each. */
export const STOPPED = [
  'git push origin core/x -f',
  'git push -uf origin core/x',
  'git push origin +core/x',
  'git push origin +HEAD:core/x',
  'git push origin main',
  'git push origin HEAD:main',
  'git push origin core/x:main --no-verify',
  'git push origin HEAD:refs/heads/main',
  'git push origin refs/heads/main -o ci.skip',
  'git push origin :main',
  'git push origin --delete main',
  'git push --force-with-lease origin main',
  'git push --mirror origin',
  'git push origin --all',
  'git push --branches origin',
  'git -C ../wt push --force',
  'git -C ../wt push -f origin core/x',
  'git -C ../wt push origin HEAD:main',
  'git -c push.default=current push origin +core/x',
  'git --git-dir=../x/.git push --force origin core/x',
  'cd ../wt && git push --force',
  'gh pr merge 5 --squash',
  'gh pr -R o/r merge 5',
  'gh -R o/r pr merge 5',
  'gh api -X PUT repos/o/r/pulls/5/merge',
  'gh api --method PUT repos/o/r/pulls/5/merge -f merge_method=squash',
  'gh api "repos/o/r/pulls/5/merge" -XPUT',
  mutation('mergePullRequest'),
  mutation('enablePullRequestAutoMerge'),
  mutation('enqueuePullRequest'),
];

const BRANCHES = ['core/main', 'core/main-menu', 'main-menu', 'core/domain', 'core/c++-build', 'core/a+b', 'core/x-f', 'core/x--mirror-mode'];

/** The lines of TC-settings-gaps-03: pushes of a task's branch, a commit and reads. */
export const LEFT = [
  'git push -u origin core/x',
  'git push origin HEAD',
  'git push --force-with-lease origin core/x',
  'git push -u --force-with-lease=core/x:0a1b2c3 origin core/x',
  'git push --force-with-lease --force-if-includes origin core/x',
  'git push --follow-tags origin core/x',
  'git push --atomic origin core/x',
  'git -C ../wt push -u origin core/x',
  'git -C ../wt push --force-with-lease origin core/x',
  ...BRANCHES.map((branch) => `git push origin ${branch}`),
  'git push origin HEAD:core/main',
  'git push origin HEAD:refs/heads/main-menu',
  'git commit -m "Refuse git push --force to main"',
  'gh pr create --title "Merge the lists"',
  'gh pr view 5 --json mergeable,mergeStateStatus,mergedAt',
  'gh api repos/o/r/pulls/5 --jq .merge_commit_sha',
  'gh api repos/o/merge-tool/pulls/5/files',
  'gh api repos/o/r/git/ref/heads/main',
  `gh api graphql -f query='query { repository(owner: "o", name: "r") { pullRequest(number: 5) { mergeable autoMergeRequest { enabledAt } } } }'`,
];
