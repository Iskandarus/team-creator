import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { HERE_LINE, NOT_SET_UP, OWN_IMAGE, heavySpec, placeIn, waitingSpec } from '../../build/heavy-runs/support.mjs';
import { CONFIG, RECORD } from '../../build/kit-settings/support.mjs';
import { edited, mergeEdit } from '../kit-settings/support.mjs';
import { EDIT_BRANCH, git, mergedProject, recordAt, shown } from '../support.mjs';

after(removeTempFolders);

const configOn = (repo, ref) => JSON.parse(shown(repo, ref, CONFIG));
const marksOf = ({ checks }) => checks.areas[0].checks.map(({ local }) => local);

test('TC-heavy-runs-03 an edit switches the cloud on in the configuration and the record alone, and an edit to this computer takes it out', () => {
  const { repo } = mergedProject(waitingSpec());
  const waiting = configOn(repo, 'main');
  assert.equal(waiting.checks.runOn, 'local');

  const on = edited(repo, waitingSpec({ cloudReady: true }));
  assert.deepEqual(on.changed, [RECORD, CONFIG]);
  assert.deepEqual(configOn(repo, EDIT_BRANCH), { ...waiting, checks: { ...waiting.checks, runOn: 'hybrid' } });
  assert.equal(recordAt(repo, EDIT_BRANCH).spec.cloudReady, true);
  assert.ok(placeIn(on.body)[1].includes(`with the image \`${OWN_IMAGE}\``), on.body);
  mergeEdit(repo);

  const back = edited(repo, heavySpec({ checks: { runOn: 'local' } }));
  assert.deepEqual(back.changed, [RECORD, CONFIG]);
  const config = configOn(repo, EDIT_BRANCH);
  assert.deepEqual(['runOn' in config.checks, 'remote' in config, marksOf(config)], [false, false, [undefined, undefined, undefined]]);
  assert.deepEqual(placeIn(back.body), [HERE_LINE]);
});

test('an edit of a team to a cloud that is not set up yet leaves it on this computer and names the steps of the owner', () => {
  const { repo } = mergedProject(heavySpec({ marked: false }));

  const { changed, body } = edited(repo, waitingSpec());

  assert.deepEqual(changed, [RECORD, CONFIG]);
  const config = configOn(repo, EDIT_BRANCH);
  assert.deepEqual([config.checks.runOn, config.remote, marksOf(config)], ['local', { account: 'main', image: OWN_IMAGE }, [true, undefined, undefined]]);
  assert.deepEqual(placeIn(body), NOT_SET_UP);
});

test('an edit to this computer beside a configuration of the project that still goes to the cloud says it is not applied', () => {
  const { repo } = mergedProject(waitingSpec({ cloudReady: true }));
  const file = join(repo, CONFIG);
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), handoffTokens: 200000 }, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Hand off later'], repo);

  const { body } = edited(repo, heavySpec({ checks: { runOn: 'local' } }));

  assert.deepEqual(placeIn(body), ['- The project\'s own autopilot.config.json is kept, so these are not applied: checks.runOn: "local".']);
});
