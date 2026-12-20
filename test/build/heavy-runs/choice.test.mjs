import { removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { validConfig } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../../../build/render/config.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { CHOSEN, CONFIG, RECORD, projectWithConfig, proposedTeam } from '../kit-settings/support.mjs';
import { CLOUD_LINE, HERE_LINE, OWN_IMAGE, PLACE, REMOTE, callsOfAws, cloudSpec, heavySpec, placeIn, waitingSpec } from './support.mjs';

after(removeTempFolders);

const HYBRID_LINE = '- The owner chose `hybrid`: the checks marked `"local": true` run on this computer (`gofmt`), every other heavy check runs in the cloud, and this computer takes over when the cloud gives no answer.';
const NONE_STAYS_LINE = '- The owner chose `hybrid`: no check is marked `"local": true`, so every heavy check runs in the cloud, and this computer takes over when the cloud gives no answer.';
const ONLY_CLOUD_LINE = '- The owner chose `cloud`: every heavy check runs in the cloud, and when it gives no answer the check stops and nothing runs on this computer.';
const NOT_SET_UP = [
  '- The cloud is not set up yet, so `checks.runOn` is `local`: every heavy check runs on this computer and nothing is paid for.',
  `- To set it up, the owner takes the steps under "What the owner sets up" of \`.claude/skills/autopilot/references/remote-checks.md\`, which comes with the kit, pushes the image \`${OWN_IMAGE}\` there and gives \`cloud-accounts.json\` of this computer the entry \`main\`.`,
  '- To switch, change `checks.runOn` in `autopilot.config.json` from `local` to `hybrid` in a pull request, or ask the creator to edit the team.',
];

const marksOf = (config) => config.checks.areas[0].checks.map(({ local }) => local);
const configOf = ({ texts }) => JSON.parse(texts.get(CONFIG));
const loaded = (raw) => validConfig(withBoard(raw, BOARD_TO_COME));

for (const { runOn, marked, marks, line } of [
  { runOn: 'hybrid', marked: true, marks: [true, undefined, undefined], line: HYBRID_LINE },
  { runOn: 'cloud', marked: false, marks: [undefined, undefined, undefined], line: ONLY_CLOUD_LINE },
]) {
  test(`TC-heavy-runs-01 a set-up cloud reaches the configuration, the record and the pull request with ${runOn}, and nothing is started in it`, () => {
    const spec = cloudSpec({ checks: { runOn }, marked });
    let team;
    const calls = callsOfAws(() => { team = proposedTeam(spec); });

    assert.deepEqual(calls, ['probe']);
    const config = configOf(team);
    assert.equal(config.checks.runOn, runOn);
    assert.deepEqual(config.remote, REMOTE);
    assert.deepEqual(marksOf(config), marks);
    assert.ok(!team.texts.get(CONFIG).includes('cloudReady'));
    const read = loaded(config);
    assert.deepEqual([read.checks.runOn, read.remote, marksOf(read)], [runOn, REMOTE, marks]);
    const { checks, remote, cloudReady } = team.record.spec;
    assert.deepEqual([checks.runOn, marksOf({ checks }), remote, cloudReady], [runOn, marks, REMOTE, true]);
    assert.deepEqual(placeIn(team.body), [line, CLOUD_LINE]);
    assert.ok(!team.body.includes(CHOSEN), team.body);
  });
}

test('TC-heavy-runs-02 the choice of this computer is recorded and said, and changes no other file than the record', () => {
  const chosen = proposedTeam(heavySpec({ marked: false, checks: { runOn: 'local' } }));
  const unasked = proposedTeam(heavySpec({ marked: false }));

  assert.equal(chosen.texts.get(CONFIG), unasked.texts.get(CONFIG));
  const config = configOf(chosen);
  assert.deepEqual(['runOn' in config.checks, 'remote' in config], [false, false]);
  assert.equal(loaded(config).remote, null);
  assert.deepEqual([...chosen.texts].filter(([path, text]) => path !== RECORD && text !== unasked.texts.get(path)), []);
  assert.deepEqual([...chosen.texts.keys()], [...unasked.texts.keys()]);
  assert.equal(chosen.record.spec.checks.runOn, 'local');
  assert.equal('runOn' in unasked.record.spec.checks, false);
  assert.deepEqual(placeIn(chosen.body), [HERE_LINE]);
  assert.ok(!unasked.body.includes(PLACE), unasked.body);
});

test('TC-heavy-runs-03 a cloud that is not set up leaves the team on this computer, one word away from it', () => {
  const team = proposedTeam(waitingSpec());

  const config = configOf(team);
  assert.equal(config.checks.runOn, 'local');
  assert.deepEqual(config.remote, { account: 'main', image: OWN_IMAGE });
  assert.deepEqual(marksOf(config), [true, undefined, undefined]);
  assert.equal(loaded(config).checks.runOn, 'local');
  const text = team.texts.get(CONFIG);
  assert.equal(text.split('"runOn": "local"').length, 2);
  assert.equal(loaded(JSON.parse(text.replace('"runOn": "local"', '"runOn": "hybrid"'))).checks.runOn, 'hybrid');
  assert.deepEqual(placeIn(team.body), NOT_SET_UP);
});

test('a hybrid team none of whose checks is marked says that every heavy check runs in the cloud', () => {
  assert.deepEqual(placeIn(proposedTeam(cloudSpec({ marked: false })).body), [NONE_STAYS_LINE, CLOUD_LINE]);
});

test('the choice of this computer takes the marks out of the configuration, and is written for a kit other than the pinned one', () => {
  const { url } = forkKit();
  const config = configOf(proposedTeam(heavySpec({ checks: { runOn: 'local' }, kit: { source: url, ref: 'v3' } })));

  assert.equal(config.checks.runOn, 'local');
  assert.deepEqual(marksOf(config), [undefined, undefined, undefined]);
  assert.equal('remote' in config, false);
});

test("a first build that keeps the project's configuration says which of the choice is not applied, and what is in force has its usual lines", () => {
  const usual = proposedTeam(heavySpec({ marked: false }));
  const { checks } = JSON.parse(usual.texts.get(CONFIG));
  const said = (spec, changes) => placeIn(proposedTeam(spec, projectWithConfig(usual, changes)).body);
  const kept = "- The project's own autopilot.config.json is kept, so these are not applied:";
  const named = `remote: ${JSON.stringify(REMOTE)}, "local": true on \`gofmt\``;

  assert.deepEqual(said(cloudSpec(), {}), [`${kept} checks.runOn: "hybrid", ${named}.`]);
  assert.deepEqual(said(cloudSpec(), { checks: { ...checks, runOn: 'hybrid' }, remote: REMOTE }), [`${kept} checks.runOn: "hybrid", ${named}.`]);
  assert.deepEqual(said(cloudSpec({ checks: { runOn: 'cloud' }, marked: false }), { checks: { ...checks, runOn: 'cloud' }, remote: REMOTE }), [ONLY_CLOUD_LINE, CLOUD_LINE]);
  assert.deepEqual(said(heavySpec({ marked: false, checks: { runOn: 'local' } }), { remote: REMOTE }), [`${kept} checks.runOn: "local".`]);
  assert.deepEqual(said(heavySpec({ marked: false, checks: { runOn: 'local' } }), {}), [HERE_LINE]);
  assert.deepEqual(said(waitingSpec({ marked: false }), {}), [`${kept} checks.runOn: "local", remote: ${JSON.stringify({ account: 'main', image: OWN_IMAGE })}.`, NOT_SET_UP[1]]);
});
