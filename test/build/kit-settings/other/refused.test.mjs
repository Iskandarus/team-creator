import { TEMPO, assertStopped, buildAt, kitWith, limit, listedOn, newProject, specAnswering, tempo } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { pinnedKitSource, removeTempFolders } from '../../../support.mjs';
import { forkKit } from '../../../setup/kit-check/named-kit.mjs';

after(removeTempFolders);

const NOT_DESCRIBED = 'team spec: otherSettings.pace.other is not a setting the kit describes.';

let made;

/** The stand-in whose v15 describes pace.tempo, the one command and pace.limit, a whole number above 0, made once. */
const kitOfLimit = () => (made ??= kitWith((own) => own.settings.push(limit())));

const stops = (otherSettings, line, standIn = kitOfLimit().url, fields = {}) => assertStopped(specAnswering(otherSettings, fields), line, { repo: newProject().repo, standIn });

test("TC-kit-new-settings-03 an answer that is not one of the kit's choices stops the build with nothing written", () => {
  stops({ [TEMPO]: 'hunter2' }, "team spec: otherSettings.pace.tempo is not one of the kit's choices.");
});

for (const value of [0, 2.5]) {
  test(`TC-kit-new-settings-03 a number that does not fit the kind stops the build with nothing written: ${value}`, () => {
    stops({ 'pace.limit': value }, 'team spec: otherSettings.pace.limit must be a whole number above 0.');
  });
}

test('TC-kit-new-settings-03 a field the description does not name stops the build with nothing written', () => {
  stops({ 'pace.other': 'fast' }, NOT_DESCRIBED);
});

test('TC-kit-new-settings-03 any field on a kit without a description stops the build with nothing written', () => {
  stops({ 'pace.other': 'fast' }, NOT_DESCRIBED, pinnedKitSource().url);
  const fork = forkKit();
  stops({ 'pace.other': 'fast' }, NOT_DESCRIBED, undefined, { kit: { source: fork.url, ref: 'v3' } });
});

test('TC-kit-new-settings-03 a setting that has a field of its own in the spec stops the build with nothing written', () => {
  stops({ 'tasks.atOnce': 3 }, 'team spec: otherSettings.tasks.atOnce has a field of its own: tasks.');
});

test("TC-kit-new-settings-03 a setting on a field the team's own answers fill is left out and named, and never asked", () => {
  const onTeamFields = (own) => own.settings.push({ ...tempo(), field: 'roles' }, { ...tempo(), field: 'service.baseUrl' });
  const kit = kitWith(onTeamFields);
  const { repo } = newProject();

  const listed = listedOn(repo, kit.url);
  const built = buildAt(repo, specAnswering(), kit.url);

  assert.equal(listed.status, 0, JSON.stringify(listed.answer));
  assert.deepEqual(listed.answer.settings.filter((name) => ['roles', 'service.baseUrl'].includes(name)), []);
  assert.deepEqual((listed.answer.questions ?? []).map(({ field }) => field), [TEMPO, 'liftedBans']);
  assert.equal(built.status, 0, built.stderr);
  assert.deepEqual(JSON.parse(built.stdout).kitLeftOut, ['settings[2]', 'settings[3]']);
});
