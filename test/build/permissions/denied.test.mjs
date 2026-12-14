import { VARIANTS } from '../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { loop, otherKit } from '../kit-profile/own-words/support.mjs';
import { denying } from './matcher.mjs';
import { permissionsFor, rule, settingsFor } from './support.mjs';

const BEFORE = ['gh pr merge*', 'git push * main', 'git push * main *', 'git push *:main', 'git push *--force', 'git push *--force *', 'git push -f*', 'git reset --hard*', 'git clean *', 'git stash*', 'git branch -D *', 'rm -rf *'];

const ADDED = [
  ...['git push *:main *', 'git push *heads/main', 'git push *heads/main *', 'git push* -f*', 'git push* -uf*', 'git push * +*', 'git push* --m*', 'git push* --al*', 'git push* --b*'],
  ...['git -* push * main', 'git -* push * main *', 'git -* push *:main', 'git -* push *:main *', 'git -* push *heads/main', 'git -* push *heads/main *', 'git -* push *--force', 'git -* push *--force *'],
  ...['git -* push* -f*', 'git -* push* -uf*', 'git -* push * +*', 'git -* push* --m*', 'git -* push* --al*', 'git -* push* --b*'],
  ...['gh pr -* merge*', 'gh -* pr merge*', 'gh api */pulls/*/merge*', 'gh api *mergePullRequest*', 'gh api *enablePullRequestAutoMerge*', 'gh api *enqueuePullRequest*'],
];

const mutation = (name) => `gh api graphql -f query='mutation { ${name}(input: {pullRequestId: "x"}) { clientMutationId } }'`;

const STOPPED = [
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

const LEFT = [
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

const { deny } = permissionsFor(VARIANTS.bot);

for (const [kit, profile] of [['the shipped profile', shippedProfile()], ['the loop profile', loop()], ['the other kit', otherKit()]]) {
  test(`TC-settings-gaps-01 the settings deny the 41 entries in their order, and credit no one, on ${kit}`, () => {
    const { permissions, ...rest } = settingsFor(VARIANTS.bot, { profile });

    assert.deepEqual(permissions.deny, [...BEFORE, ...ADDED].map(rule));
    assert.equal(permissions.deny.length, 41);
    assert.deepEqual(permissions.deny.filter((entry) => entry.endsWith(':*)')), []);
    assert.deepEqual(rest, { includeCoAuthoredBy: false, attribution: { commit: '', pr: '', commitTrailers: false } });
  });
}

for (const line of STOPPED) {
  test(`TC-settings-gaps-02 a force push, a push to main and a merge are denied: ${line}`, () => {
    assert.notDeepEqual(denying(deny, line), []);
  });
}

for (const line of LEFT) {
  test(`TC-settings-gaps-03 a push of a task's branch, a commit and a read are not denied: ${line}`, () => {
    assert.deepEqual(denying(deny, line), []);
  });
}
