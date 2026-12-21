import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CONFIG, RECORD, TEMPO, assertStopped, buildAt, chosenIn, kitWith, proposeAt, specAnswering } from '../../build/kit-settings/other/support.mjs';
import { changedOn } from '../../build/described-kit/support.mjs';
import { OWNERS_KIT, addVersion, copyOf, describedTree, teamOn, versionDescription } from '../../setup/kit-version/support.mjs';
import { EDIT_BRANCH, git, shown } from '../support.mjs';
import { mergeEdit } from './support.mjs';

after(removeTempFolders);

let made;

/** The team of TC-kit-new-settings-01, merged on v15 of the stand-in with pace.tempo fast, made once. */
const fastTeam = () => (made ??= teamOn(kitWith(), specAnswering({ [TEMPO]: 'fast' })));

/** The edit of the team in `repo` to `tempo`, built and proposed on the stand-in of `team`: the paths it changes and its pull request. */
function editTo(team, repo, tempo, fields = {}) {
  const built = buildAt(repo, specAnswering({ [TEMPO]: tempo }, fields), team.kit.url);
  assert.equal(built.status, 0, built.stderr);
  const proposed = proposeAt(repo, team.kit.url);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { changed: changedOn(repo, EDIT_BRANCH), body: proposed.pulls[0].body };
}

test("TC-kit-new-settings-04 an edit to the kit's own value takes the field out, and an edit back gives the first configuration byte for byte", () => {
  const team = copyOf(fastTeam());
  const first = shown(team.repo, 'main', CONFIG);

  const steady = editTo(team, team.repo, 'steady');
  assert.deepEqual(steady.changed, [RECORD, CONFIG]);
  assert.equal(Object.hasOwn(JSON.parse(shown(team.repo, EDIT_BRANCH, CONFIG)), 'pace'), false);
  mergeEdit(team.repo);

  editTo(team, team.repo, 'fast');
  assert.deepEqual(shown(team.repo, EDIT_BRANCH, CONFIG), first);
});

test('TC-kit-new-settings-04 a configuration the project changed by hand stays byte for byte, and the pull request names the setting as not applied', () => {
  const team = copyOf(fastTeam());
  const file = join(team.repo, CONFIG);
  writeFileSync(file, `${JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), tasks: { atOnce: 4 } }, null, 2)}\n`);
  git(['commit', '-q', '-am', 'Run four tasks at once'], team.repo);
  const kept = shown(team.repo, 'main', CONFIG);

  const { body } = editTo(team, team.repo, 'steady');

  assert.deepEqual(shown(team.repo, EDIT_BRANCH, CONFIG), kept);
  assert.ok(chosenIn(body).includes('- The project\'s own autopilot.config.json is kept, so these are not applied: pace.tempo: "steady".'), body);
});

test('TC-kit-new-settings-04 an edit to a version without the setting stops with the line of a setting the kit lacks', () => {
  const team = teamOn(kitWith(), specAnswering({ [TEMPO]: 'fast' }));
  addVersion(team.kit, 'v16', describedTree(versionDescription((own) => {
    own.settings = own.settings.filter(({ field }) => field !== TEMPO);
  })));
  const kit = { source: OWNERS_KIT, ref: 'v16' };

  assertStopped(specAnswering({ [TEMPO]: 'fast' }, { kit }), `the kit at v16 of ${OWNERS_KIT} has no setting pace.tempo, and nothing was written: leave it out of the team spec, or name a kit that has it`, { repo: team.repo, standIn: team.kit.url });
});
