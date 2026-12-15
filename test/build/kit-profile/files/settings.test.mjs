import { VARIANTS, profileWith, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { loop, otherKit, profileOf } from '../own-words/support.mjs';

const READS = ['git status *', 'git diff *', 'git log *', 'git show *', 'git rev-parse *', 'git merge-base *', 'git branch --show-current', 'git fetch *', 'git add *', 'git commit *'].map((command) => `Bash(${command})`);
const DEFAULT_CHECKS = ['Bash(node scripts/form/check-commit-messages.mjs *)', 'Bash(node scripts/check-repo-form.mjs *)'];
const TOOLS = ['Bash(gofmt -l *)', 'Bash(go vet *)', 'Bash(go test *)'];
const DENIED = [
  'Bash(gh pr merge*)',
  'Bash(git push * main)',
  'Bash(git push * main *)',
  'Bash(git push *:main)',
  'Bash(git push *--force)',
  'Bash(git push *--force *)',
  'Bash(git push -f*)',
  'Bash(git reset --hard*)',
  'Bash(git clean *)',
  'Bash(git stash*)',
  'Bash(git branch -D *)',
  'Bash(rm -rf *)',
  'Bash(git push *:main *)',
  'Bash(git push *heads/main)',
  'Bash(git push *heads/main *)',
  'Bash(git push* -f*)',
  'Bash(git push* -uf*)',
  'Bash(git push * +*)',
  'Bash(git push* --m*)',
  'Bash(git push* --al*)',
  'Bash(git push* --b*)',
  'Bash(git -* push * main)',
  'Bash(git -* push * main *)',
  'Bash(git -* push *:main)',
  'Bash(git -* push *:main *)',
  'Bash(git -* push *heads/main)',
  'Bash(git -* push *heads/main *)',
  'Bash(git -* push *--force)',
  'Bash(git -* push *--force *)',
  'Bash(git -* push* -f*)',
  'Bash(git -* push* -uf*)',
  'Bash(git -* push * +*)',
  'Bash(git -* push* --m*)',
  'Bash(git -* push* --al*)',
  'Bash(git -* push* --b*)',
  'Bash(gh pr -* merge*)',
  'Bash(gh -* pr merge*)',
  'Bash(gh api */pulls/*/merge*)',
  'Bash(gh api *mergePullRequest*)',
  'Bash(gh api *enablePullRequestAutoMerge*)',
  'Bash(gh api *enqueuePullRequest*)',
  'mcp__github__merge_pull_request',
  'mcp__*__merge_pull_request',
];

const permissionsOn = (profile) => JSON.parse(teamOn(VARIANTS.bot, profile).get('.claude/settings.json')).permissions;
const formCheck = (run, held = 'kit') => ({ formCheck: { commands: [{ run, held }] } });
const byItsInstaller = (profile) => ({ ...profile, install: { way: 'command', run: './install.sh', files: [], seeds: [] } });

const REFUSED = [
  ...['./kit verify *', './kit verify && git push --force', './kit verify; gh pr merge', './kit verify | sh', './kit verify $HOME', './kit verify <task>', './kit merge', './kit push --force', './other verify', 'npx kit verify', 'gh pr merge --auto', 'git push --force origin main'].map((run) => [run, 'kit']),
  ...['node -e 1', 'node --import ./x.mjs tools/check.mjs', 'bash -c tools/check.mjs'].map((run) => [run, 'tools/check.mjs']),
];

const REFUSED_TOO = [
  ['kit verify', 'kit'],
  ['gh api repos/a/b/pulls/1', 'gh'],
  ['A=tools/kit gh pr close 1', 'A=tools/kit'],
  ['node inspect x.mjs', 'inspect'],
  ['node ./tools/check.mjs', 'tools/check.mjs'],
  ['deno tools/check.mjs', 'tools/check.mjs'],
  ['./tools/ verify', 'tools/'],
  ['./merge main', 'merge'],
  ['./kit verify --Force', 'kit'],
  ['./kit verify --force-with-lease', 'kit'],
  ['./kit verify --push=all', 'kit'],
  ['./kit  verify', 'kit'],
];

const ALLOWED = [
  ['node tools/check.mjs --all', 'tools/check.mjs'],
  ['./kit verify --all', 'kit'],
  ['tools/check.sh', 'tools/check.sh'],
  ['bash tools/check.sh form src/a,b', 'tools/check.sh: text form'],
];

const LOOKED_UP = [
  ['bash npx -y pkg', 'npx'],
  ['sh npm publish', 'npm'],
  ['sh kit verify', 'kit'],
  ['bash kit verify', 'kit'],
];

const NOT_LOOKED_UP = [
  ['bash tools/check.sh', 'tools/check.sh'],
  ['node kit verify', 'kit'],
];

test('TC-kit-own-files-03 the settings allow the git reads, the checks the kit has and the checks of the project, and deny the same whatever the kit', () => {
  const kits = [
    [shippedProfile(), [...READS, ...DEFAULT_CHECKS, ...TOOLS]],
    [loop(), [...READS, ...TOOLS]],
    [otherKit(), [...READS, 'Bash(./kit verify)', ...TOOLS]],
  ];

  for (const [profile, allow] of kits) assert.deepEqual(permissionsOn(profile), { allow, deny: DENIED });
});

for (const [run, held] of REFUSED) {
  test(`TC-kit-own-files-04 a form check that could do more than check is not allowed: ${run}`, () => {
    assert.deepEqual(permissionsOn(profileOf(formCheck(run, held))), permissionsOn(loop()));
  });
}

test('TC-kit-own-files-04 no form check is allowed for a kit its own installer puts in the project', () => {
  assert.deepEqual(permissionsOn(byItsInstaller(profileOf(formCheck('./kit verify')))), permissionsOn(loop()));
});

for (const [run, held] of ALLOWED) {
  test(`TC-kit-own-files-04 a form check that starts the kit's own file is allowed exactly as written: ${run}`, () => {
    const { allow, deny } = permissionsOn(profileOf(formCheck(run, held)));

    assert.deepEqual(allow, [...READS, `Bash(${run})`, ...TOOLS]);
    assert.deepEqual(deny, DENIED);
  });
}

for (const [run, held] of LOOKED_UP) {
  test(`TC-kit-own-files-07 a shell started on a name it looks up in PATH is not allowed: ${run}`, () => {
    assert.deepEqual(permissionsOn(profileOf(formCheck(run, held))), permissionsOn(loop()));
  });
}

for (const [run, held] of NOT_LOOKED_UP) {
  test(`TC-kit-own-files-07 a file that is not looked up in PATH is allowed exactly as written: ${run}`, () => {
    assert.deepEqual(permissionsOn(profileOf(formCheck(run, held))), { allow: [...READS, `Bash(${run})`, ...TOOLS], deny: DENIED });
  });
}

test('a line the shell or node reads as another program, a folder, a barred word in another form and a double space are not allowed', () => {
  for (const [run, held] of REFUSED_TOO) assert.deepEqual(permissionsOn(profileOf(formCheck(run, held))), permissionsOn(loop()), run);
});

test("the default kit's two checks are allowed only where its files stand in the project", () => {
  assert.deepEqual(permissionsOn(byItsInstaller(shippedProfile())).allow, [...READS, ...TOOLS]);
});

test("a form check beside the default kit's own is allowed as written, and nothing under another capability is", () => {
  const shipped = { run: 'node scripts/check-repo-form.mjs', held: 'scripts/check-repo-form.mjs' };
  const mine = { run: './kit verify', held: 'kit' };
  const other = { commands: [{ run: './kit other', held: 'kit' }] };

  const { allow } = permissionsOn(profileWith({ capabilities: { formCheck: { commands: [shipped, mine] }, review: other, journal: other }, beyond: [{ name: 'a', sentence: 'b', ...mine, run: './kit more' }] }));

  assert.deepEqual(allow, [...READS, ...DEFAULT_CHECKS, 'Bash(./kit verify)', ...TOOLS]);
});
