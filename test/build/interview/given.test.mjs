import { START, answerOn, runOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { emptyRepo, removeTempFolders, specOf } from '../../support.mjs';
import { mergedProject, runRead } from '../../edit/support.mjs';
import { SETTING_NAMES } from '../../../setup/kit-check/settings/table.mjs';
import { atOnce, kitWith, listedOn, newProject } from '../kit-settings/other/support.mjs';

after(removeTempFolders);

const PLACE = 'https://example.org/secret-place.git';

/** Each answer of another command that is not whole, with the key the refusal names. */
const CUT_SHORT = [
  { input: { settings: {} }, key: 'settings.settings' },
  { input: { settings: { ok: true, clouds: [] } }, key: 'settings.settings' },
  { input: { settings: { ok: true, settings: [] } }, key: 'settings.clouds' },
  { input: { settings: { ok: true, settings: ['pace.tempo'], clouds: [] } }, key: 'settings.questions' },
  { input: { read: {} }, key: 'read.mode' },
  { input: { read: { kitLock: { kind: 'other', source: PLACE, tag: 'v3' }, kits: [] } }, key: 'read.mode' },
  { input: { read: { mode: 'build', kits: [] } }, key: 'read.kitLock' },
  { input: { read: { mode: 'build', kitLock: { source: PLACE }, kits: [] } }, key: 'read.kitLock.kind' },
  { input: { read: { mode: 'build', kitLock: null } }, key: 'read.kits' },
  { input: { read: { mode: 'edit', kits: [] } }, key: 'read.kitVersion' },
];

test('an answer of another command that is cut short is refused by the key it lacks', () => {
  for (const { input, key } of CUT_SHORT) {
    const { status, stdout, answer } = runOn({ ...START, ...input });
    assert.equal(status, 1, `${JSON.stringify(input)}: ${stdout}`);
    assert.ok(answer.reason.startsWith(`${key} `), `${key}: ${answer.reason}`);
    assert.ok(!stdout.includes(PLACE), stdout);
  }
});

test('an answer that says it could not tell is waited for like one not given', () => {
  const reason = 'the kit cannot be read';

  assert.deepEqual(answerOn({ ...START, settings: { ok: false, reason }, read: { ok: false, reason } }).judge.map(({ key }) => key), ['read', 'settings']);
});

test('the answers the two commands really print are taken whole', () => {
  const repo = newProject().repo;
  const described = listedOn(repo, kitWith((own) => own.settings.push(atOnce(4))).url).answer;
  const failed = listedOn(repo, undefined).answer;
  const teams = [emptyRepo(), mergedProject(specOf('go-cli')).repo].map((project) => JSON.parse(runRead(project).stdout));

  assert.equal(described.ok, true);
  assert.deepEqual(answerOn({ ...START, settings: described }).judge, []);
  assert.deepEqual(answerOn({ ...START, settings: failed }).judge.map(({ key }) => key), ['settings']);
  assert.deepEqual(teams.map(({ mode }) => mode), ['build', 'edit']);
  for (const read of teams) assert.deepEqual(answerOn({ ...START, read }).judge, []);
});

test('every setting of the creator has a question of its own', () => {
  assert.equal(runOn({ ...START, settings: { ok: true, settings: SETTING_NAMES, clouds: [] } }).status, 0);
});
