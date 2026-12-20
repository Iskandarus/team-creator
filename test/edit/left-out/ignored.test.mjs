import { EDIT_BRANCH, TEAM_RECORD, branches, buildAndPropose, editSpec, git, mergedProject, runBuild, runPropose, setupEnvironment, shown, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { commitText } from './support.mjs';

after(removeTempFolders);

const WEB_AGENT = '.claude/agents/web.md';
const REVIEWER = '.claude/agents/reviewer.md';
const REFUSED = `Files at the paths the build wrote are the owner's, not the team's: ${WEB_AGENT} (git ignores it). Nothing was committed; the owner stops ignoring them in .gitignore, and runs the build again.\n`;

test('TC-edit-says-unapplied-05 an edit that wrote a new team file git ignores is refused by name, and proposed once git sees the file', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const before = readFileSync(join(repo, '.gitignore'), 'utf8');
  commitText(repo, '.gitignore', `${before}${WEB_AGENT}\n`, 'Ignore the agent of the page');

  const refused = buildAndPropose(repo, editSpec());

  assert.equal(refused.built.status, 0, refused.built.stderr);
  assert.equal(refused.proposed.status, 1, refused.proposed.stdout);
  assert.equal(refused.proposed.stderr, REFUSED);
  assert.deepEqual([branches(repo), refused.pulls()], [['main'], []]);

  commitText(repo, '.gitignore', before, 'Let git see the agent of the page');
  const { proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(pulls().length, 1);
  assert.match(shown(repo, EDIT_BRANCH, WEB_AGENT).toString('utf8'), /^name: web$/m);
});

/** A merged team whose project then put `rule` on the team's folder into its .gitignore. */
function teamUnderRule(rule) {
  const { repo } = mergedProject(specOf('go-cli'));
  commitText(repo, '.gitignore', `${readFileSync(join(repo, '.gitignore'), 'utf8')}${rule}\n`, "Ignore the team's folder");
  return repo;
}

const changedIn = (repo) => git(['diff', '--name-status', `main...${EDIT_BRANCH}`], repo).split('\n');

for (const rule of ['.claude/', '.claude/*']) {
  test(`TC-edit-says-unapplied-07 team files git tracks are proposed though the project ignores their folder by ${rule}, and a new one there is refused by name`, () => {
    const repo = teamUnderRule(rule);

    const added = buildAndPropose(repo, editSpec());

    assert.equal(added.built.status, 0, added.built.stderr);
    assert.deepEqual([added.proposed.status, added.proposed.stderr], [1, REFUSED]);
    assert.deepEqual([git(['diff', '--cached', '--name-only'], repo), branches(repo), added.pulls()], ['', ['main'], []]);

    const other = teamUnderRule(rule);
    const ordinary = { ...editSpec(), roles: specOf('go-cli').roles };
    const { built, proposed, pulls } = buildAndPropose(other, ordinary);

    assert.deepEqual([built.status, proposed.status], [0, 0], `${built.stderr}${proposed.stderr}`);
    assert.equal(pulls().length, 1);
    const changed = changedIn(other);
    for (const path of [REVIEWER, TEAM_RECORD]) assert.ok(changed.includes(`M\t${path}`), changed.join('\n'));
    assert.match(shown(other, EDIT_BRANCH, REVIEWER).toString('utf8'), /^- Releases, as /m);
    assert.deepEqual([git(['status', '--porcelain'], other), git(['branch', '--show-current'], other)], ['', 'main']);
  });
}

test('an edit removes the agent of a dropped role from a folder the project ignores, also when git holds the removal already', () => {
  const { docs, ...roles } = specOf('go-cli').roles;
  for (const staged of [false, true]) {
    const repo = teamUnderRule('.claude/');
    assert.equal(runBuild({ ...specOf('go-cli'), roles }, repo).status, 0);
    if (staged) git(['add', '-u'], repo);

    const proposed = runPropose(repo, setupEnvironment().env);

    assert.equal(proposed.status, 0, proposed.stderr);
    assert.ok(changedIn(repo).includes('D\t.claude/agents/docs.md'), changedIn(repo).join('\n'));
    assert.equal(git(['status', '--porcelain'], repo), '');
  }
});
