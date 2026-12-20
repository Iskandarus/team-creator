import { EDIT_BRANCH, branches, buildAndPropose, editSpec, mergedProject, shown, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { commitText } from './support.mjs';

after(removeTempFolders);

const WEB_AGENT = '.claude/agents/web.md';

test('TC-edit-says-unapplied-05 an edit that wrote a new team file git ignores is refused by name, and proposed once git sees the file', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  const before = readFileSync(join(repo, '.gitignore'), 'utf8');
  commitText(repo, '.gitignore', `${before}${WEB_AGENT}\n`, 'Ignore the agent of the page');

  const refused = buildAndPropose(repo, editSpec());

  assert.equal(refused.built.status, 0, refused.built.stderr);
  assert.equal(refused.proposed.status, 1, refused.proposed.stdout);
  assert.equal(refused.proposed.stderr, `Files at the paths the build wrote are the owner's, not the team's: ${WEB_AGENT} (git ignores it). Nothing was committed; the owner stops ignoring them in .gitignore, and runs the build again.\n`);
  assert.deepEqual([branches(repo), refused.pulls()], [['main'], []]);

  commitText(repo, '.gitignore', before, 'Let git see the agent of the page');
  const { proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(proposed.status, 0, proposed.stderr);
  assert.equal(pulls().length, 1);
  assert.match(shown(repo, EDIT_BRANCH, WEB_AGENT).toString('utf8'), /^name: web$/m);
});
