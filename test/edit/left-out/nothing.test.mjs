import { VENDOR_RULE, mergedProject, commitRecordHash, specOf, teamOfEarlierCreator } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../../support.mjs';
import { TODAYS, commitText, nothingProposed } from './support.mjs';

after(removeTempFolders);

const CONFIG = 'autopilot.config.json';
const textOf = (repo, path) => readFileSync(join(repo, path), 'utf8');
const merged = () => mergedProject(specOf('go-cli')).repo;

function withVendorRule() {
  const repo = merged();
  commitText(repo, 'CLAUDE.md', `${textOf(repo, 'CLAUDE.md')}${VENDOR_RULE}\n`, 'Keep vendor/ as upstream has it');
  return repo;
}

function carriedOver() {
  const now = textOf(merged(), 'CLAUDE.md');
  const { repo } = teamOfEarlierCreator();
  commitText(repo, 'CLAUDE.md', now, 'Take the rule on kit files over');
  return repo;
}

function configWrittenAgain() {
  const repo = merged();
  commitRecordHash(repo, CONFIG, 'another text');
  commitText(repo, CONFIG, `${JSON.stringify(JSON.parse(textOf(repo, CONFIG)), null, 4)}\n`, 'Indent the configuration by four');
  return repo;
}

const TEAMS = [
  ['(a) no file changed', merged],
  ['(b) a line of the project in a file whose text of the creator is the same', withVendorRule],
  ['(c) the change of the creator carried over by the owner', carriedOver],
  ['(d) the configuration written again with the same values', configWrittenAgain],
];

for (const [label, team] of TEAMS) {
  test(`TC-edit-says-unapplied-03 an edit with nothing to change and nothing left out keeps its message: ${label}`, () => {
    const { stdout } = nothingProposed(team(), specOf('go-cli'));

    assert.equal(stdout, `{"ok":true,"nothingToPropose":true,"message":"${TODAYS}"}\n${TODAYS}\n`);
  });
}
