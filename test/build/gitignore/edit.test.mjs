import { git, removeTempFolders, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { EDIT_BRANCH, buildAndPropose, editSpec, mergedProject, recordAt, shown } from '../../edit/support.mjs';
import { GITIGNORE, useExcludesFile } from './support.mjs';

after(removeTempFolders);

const MAIN_GITIGNORE = [
  ['as merged', () => {}, '.autopilot/\n'],
  ['with the line removed on main', (repo) => {
    writeFileSync(join(repo, GITIGNORE), 'node_modules/\n');
    git(['add', GITIGNORE], repo);
    git(['commit', '-q', '-m', 'Ignore node_modules only'], repo);
    git(['push', '-q', 'origin', 'main'], repo);
  }, 'node_modules/\n'],
];

for (const [name, change, text] of MAIN_GITIGNORE) {
  test(`TC-ignore-autopilot-state-05 an edit of the team keeps main's .gitignore ${name} byte for byte`, () => {
    const { repo } = mergedProject(specOf('go-cli'));
    useExcludesFile(repo);
    change(repo);
    const before = shown(repo, 'main', GITIGNORE);
    assert.equal(before?.toString('utf8'), text);

    const { built, proposed, pulls } = buildAndPropose(repo, editSpec());

    assert.equal(built.status, 0, built.stderr);
    assert.equal(proposed.status, 0, proposed.stderr);
    assert.deepEqual(shown(repo, EDIT_BRANCH, GITIGNORE), before);
    assert.ok(!pulls()[0].body.includes('Lines added to `.gitignore`'), pulls()[0].body);
    assert.equal(Object.hasOwn(recordAt(repo, EDIT_BRANCH).files, GITIGNORE), false);
  });
}
