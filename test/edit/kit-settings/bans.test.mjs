import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CHOSEN, CONFIG, RECORD, specWith } from '../../build/kit-settings/support.mjs';
import { EDIT_BRANCH, git, mergedProject, recordAt, sectionText, shown } from '../support.mjs';
import { edited, mergeEdit } from './support.mjs';

after(removeTempFolders);

const answered = (liftedBans) => specWith({ liftedBans });
const configOn = (repo, ref) => JSON.parse(shown(repo, ref, CONFIG));

test('TC-lifted-bans-05 an edit closes the command again, and an edit back opens it, each in the configuration and the record alone', () => {
  const { repo } = mergedProject(answered(['gh api']));

  const closed = edited(repo, answered([]));
  assert.deepEqual(closed.changed, [RECORD, CONFIG]);
  assert.equal('liftedBans' in configOn(repo, EDIT_BRANCH), false);
  assert.deepEqual(recordAt(repo, EDIT_BRANCH).spec.liftedBans, []);
  mergeEdit(repo);

  const opened = edited(repo, answered(['gh api']));
  assert.deepEqual(opened.changed, [RECORD, CONFIG]);
  assert.deepEqual(configOn(repo, EDIT_BRANCH).liftedBans, ['gh api']);
});

test('TC-lifted-bans-05 a configuration the project changed stays, and no line says the command is open', () => {
  const { repo } = mergedProject(specWith());
  const file = join(repo, CONFIG);
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), handoffTokens: 200000 }, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Hand off later'], repo);
  const kept = shown(repo, 'main', CONFIG);

  const { body } = edited(repo, answered(['gh api']));

  assert.deepEqual(shown(repo, EDIT_BRANCH, CONFIG), kept);
  assert.ok(body.includes('\n  - `liftedBans`: `["gh api"]`\n'), body);
  assert.deepEqual(sectionText(body, CHOSEN).split('\n').filter(Boolean).slice(1), ['- The project\'s own autopilot.config.json is kept, so these are not applied: liftedBans: ["gh api"].']);
  assert.ok(!body.includes('in the sessions of the autopilot: open'), body);
});
