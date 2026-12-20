import { git, projectWithOrigin, removeTempFolders, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { validConfig } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../../../build/render/config.mjs';
import { mergedProject } from '../../edit/support.mjs';
import { fakeKit } from '../../setup/kit-check/support.mjs';
import { CONFIG, OWNERS_KIT, STILL_OPEN, assertStopped, chosenIn, installWithout, projectWithConfig, proposedTeam, ranMarker, specWith, without } from './support.mjs';

after(removeTempFolders);

const SETTINGS = '.claude/settings.json';
const YES = { liftedBans: ['gh api'] };
const OPEN = '- `gh api` in the sessions of the autopilot: open (`liftedBans` of `autopilot.config.json`). A session nobody watches can then reach the whole GitHub API, and only the rules of the team and the settings of `.claude/settings.json` stand in the way. It counts once this is merged and fetched, and taking the field out closes it again.';
const CLOSED = '- `gh api` in the sessions of the autopilot: closed, as the kit ships it.';

let usual;
const usualTeam = () => (usual ??= proposedTeam(specWith()));
const differing = (texts) => [...texts].filter(([path, text]) => text !== usualTeam().texts.get(path)).map(([path]) => path);

for (const liftedBans of [['gh api'], ['gh api', 'gh api']]) {
  test(`TC-lifted-bans-01 a yes opens the one command in the configuration and changes no other permission: ${JSON.stringify(liftedBans)}`, () => {
    const { texts, record, body } = proposedTeam(specWith({ liftedBans }));

    const config = JSON.parse(texts.get(CONFIG));
    assert.deepEqual(config.liftedBans, ['gh api']);
    assert.deepEqual(validConfig(withBoard(config, BOARD_TO_COME)).liftedBans, ['gh api']);
    assert.deepEqual(record.spec.liftedBans, liftedBans);
    assert.equal(texts.get(SETTINGS), usualTeam().texts.get(SETTINGS));
    assert.equal(JSON.parse(texts.get(SETTINGS)).permissions.deny.filter((rule) => rule.startsWith('Bash(gh api ')).length, 4);
    assert.deepEqual(differing(texts), [CONFIG]);
    assert.deepEqual(chosenIn(body), [OPEN]);
  });
}

test('TC-lifted-bans-02 a no is recorded and said, and the configuration is the one of a spec without the field', () => {
  const { texts, record, body } = proposedTeam(specWith({ liftedBans: [] }));

  assert.equal('liftedBans' in JSON.parse(texts.get(CONFIG)), false);
  assert.deepEqual(differing(texts), []);
  assert.deepEqual([...texts.keys()], [...usualTeam().texts.keys()]);
  assert.deepEqual(record.spec.liftedBans, []);
  assert.deepEqual(chosenIn(body), [CLOSED]);
  assert.equal('liftedBans' in usualTeam().record.spec, false);
  assert.ok(!usualTeam().body.includes('`gh api` in the sessions'));
});

const NOT_LIFTABLE = 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: liftedBans[0] is not a ban the kit can lift; it can lift "gh api".';
const REFUSED = [
  ...['gh api', true, null].map((value) => [value, 'team spec: liftedBans must be a list.']),
  ...['gh pr merge', 'Bash(gh api *)', '', 1].map((item) => [[item], NOT_LIFTABLE]),
];

for (const [liftedBans, line] of REFUSED) {
  test(`TC-lifted-bans-03 a value that does not fit stops the build with one line: ${JSON.stringify(liftedBans)}`, () => {
    assertStopped(specWith({ liftedBans }), line);
  });
}

/** The pull request's lines on the settings after a first build of `spec` that keeps a configuration with `liftedBans`. */
function chosenBesideKept(spec, liftedBans) {
  const project = projectWithConfig(usualTeam(), { liftedBans });
  const { repo, body } = proposedTeam(spec, project);
  assert.equal(git(['show', `creator/build-team:${CONFIG}`], repo), git(['show', `origin/main:${CONFIG}`], repo));
  return chosenIn(body);
}

test('TC-lifted-bans-07 (b) a first build that keeps a configuration with the command open says so, though the spec says nothing of it', () => {
  assert.deepEqual(chosenBesideKept(specWith(), ['gh api']), [STILL_OPEN]);
});

test('TC-lifted-bans-07 (c) a kept configuration that names the command twice holds the yes of the owner', () => {
  assert.deepEqual(chosenBesideKept(specWith(YES), ['gh api', 'gh api']), [OPEN]);
});

const newMarker = () => join(tempFolder('lifted-bans-marker-'), 'marker');

for (const [settings, fields] of [[['liftedBans'], YES], [['tasks.atOnce', 'liftedBans'], { ...YES, tasks: { atOnce: 5 } }]]) {
  const named = settings.join(', ');

  test(`TC-lifted-bans-04 (a) the default kit at an older tag without ${named} stops the build`, () => {
    const marker = newMarker();
    const { url } = fakeKit('v12', { change: without(settings, marker) });

    assertStopped(specWith({ kit: { source: OWNERS_KIT, ref: 'v12' }, ...fields }), `the kit at v12 of ${OWNERS_KIT} has no setting ${named}, and nothing was written: leave it out of the team spec, or name a kit that has it`, { standIn: url });
    assert.equal(ranMarker(marker), false);
  });

  test(`TC-lifted-bans-04 (b) an edit of a team whose installed kit has no ${named} stops`, () => {
    const marker = newMarker();
    const { repo } = mergedProject(specWith());
    installWithout(repo, settings, marker);

    assertStopped(specWith(fields), `the kit installed in the project has no setting ${named}, and nothing was written: the owner updates the kit first, or ${named} is left out of the team spec`, { repo });
    assert.equal(ranMarker(marker), false);
  });
}
