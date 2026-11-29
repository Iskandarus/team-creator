import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { GITIGNORE, UNCOMMITTED, branchExists, built, projectWith, proposed, textIn } from './support.mjs';

after(removeTempFolders);

const OWNER_CHANGES = [
  ['(a) a committed .gitignore with an uncommitted line of the owner', 'node_modules/\nowner-uncommitted/\n', () => {
    const { repo } = projectWith('node_modules/\n');
    appendFileSync(join(repo, GITIGNORE), 'owner-uncommitted/\n');
    return repo;
  }],
  ['(b) an untracked .gitignore the owner wrote', 'owner-untracked/\n', () => {
    const { repo } = projectWith();
    writeFileSync(join(repo, GITIGNORE), 'owner-untracked/\n');
    return repo;
  }],
  ['(c) a committed .gitignore that ignores .claude/* with an uncommitted line of the owner', '.claude/*\nowner-uncommitted/\n', () => {
    const { repo } = projectWith('.claude/*\n');
    appendFileSync(join(repo, GITIGNORE), 'owner-uncommitted/\n');
    return repo;
  }],
];

for (const [given, text, project] of OWNER_CHANGES) {
  test(`TC-ignore-autopilot-state-07 ${given} gains no line, and nothing is proposed`, () => {
    const repo = project();

    assert.deepEqual(built(repo).gitignoreAdded, []);
    assert.equal(textIn(repo), text);

    const result = proposed(repo);

    assert.equal(result.status, 1, result.stdout);
    assert.equal(result.stderr.trim(), UNCOMMITTED);
    assert.equal(branchExists(repo), false);
  });
}
