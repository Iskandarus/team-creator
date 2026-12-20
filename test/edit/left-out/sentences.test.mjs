import { TEAM_RECORD, VENDOR_RULE, buildAndPropose, commitProjectEdits, editSpec, git, mergedProject, shown, specOf, teamOfEarlierCreator } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { CARRY, EDITED, FIRST_LINE, OTHER_BYTES, commitText, listedUnder, mergeEdit, nothingProposed } from './support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';

function teamWithVendorRule() {
  const { repo, earlier } = teamOfEarlierCreator();
  commitText(repo, 'CLAUDE.md', `${earlier}${VENDOR_RULE}\n`, 'Keep vendor/ as upstream has it');
  return repo;
}

function assertNamesKitFiles(message) {
  assert.ok(message.startsWith(`${FIRST_LINE}\n`), message);
  assert.ok(!message.includes('already what the creator would write'), message);
  assert.deepEqual(listedUnder(message, EDITED), [`- \`CLAUDE.md\` (${OTHER_BYTES}). The section "Kit files" was not applied. The changes to the section "Branches and pull requests" were not applied. They are measured against the project's file, as the creator could not rebuild its earlier version.`]);
  const lines = message.split('\n');
  for (const line of ['--- CLAUDE.md (as the project has it)', '+## Kit files']) assert.ok(lines.includes(line), message);
  assert.ok(message.endsWith(`\n${CARRY}`), message);
}

test('TC-edit-says-unapplied-01 an edit that only left sentences out of a kept file names the file and the sentences', () => {
  const { message } = nothingProposed(teamWithVendorRule(), specOf('go-cli'));

  assertNamesKitFiles(message);
});

test('TC-edit-says-unapplied-08 the message is the same in a project whose attributes show no diff of Markdown', () => {
  const repo = teamWithVendorRule();
  writeFileSync(join(repo, '.gitattributes'), '*.md -diff\n');
  git(['add', '--', '.gitattributes'], repo);
  git(['commit', '-q', '-m', 'Show no diff of Markdown'], repo);

  const { message } = nothingProposed(repo, specOf('go-cli'));

  assertNamesKitFiles(message);
});

test('TC-edit-says-unapplied-02 every run of an edit already merged names the sections and the fields left out, and no file it changes nothing in', () => {
  const { repo } = mergedProject(specOf('go-cli'));
  commitProjectEdits(repo);
  const config = JSON.parse(readFileSync(join(repo, CONFIG), 'utf8'));
  config.worktrees.copy = ['notes.txt'];
  commitText(repo, CONFIG, `${JSON.stringify(config, null, 2)}\n`, 'Copy the notes into each worktree');
  const { proposed } = buildAndPropose(repo, editSpec());
  assert.equal(proposed.status, 0, proposed.stderr);
  mergeEdit(repo);

  const messages = [1, 2].map(() => {
    const { message } = nothingProposed(repo, editSpec());
    assert.deepEqual(readFileSync(join(repo, TEAM_RECORD)), shown(repo, 'main', TEAM_RECORD));
    return message;
  });

  const [message] = messages;
  assert.equal(messages[1], message);
  const listed = listedUnder(message, EDITED);
  const rules = listed.find((line) => line.startsWith('- `CLAUDE.md`'));
  assert.ok(rules?.includes('The section "Releases" was not applied.'), message);
  const at = listed.findIndex((line) => line.startsWith(`- \`${CONFIG}\``));
  assert.ok(listed[at]?.includes('kept whole. The fields the creator would set:'), message);
  const fields = listed.slice(at + 1).filter((line) => line.startsWith('  - '));
  assert.equal(fields.filter((line) => line.startsWith('  - `roles.web`: ')).length, 1, message);
  assert.equal(fields.filter((line) => line.startsWith('  - `worktrees.copy`: `[]`')).length, 1, message);
  assert.ok(!message.includes('.claude/agents/core.md'), message);
  assert.equal(git(['status', '--porcelain'], repo), '');
});
