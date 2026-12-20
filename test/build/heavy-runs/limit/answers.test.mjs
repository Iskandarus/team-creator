import { removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { validConfig } from '../../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../../../../build/render/config.mjs';
import { forkKit } from '../../../setup/kit-check/named-kit.mjs';
import { CONFIG, assertStopped, projectWithConfig, proposedTeam } from '../../kit-settings/support.mjs';
import { REMOTE, cloudSpec, heavySpec, limitedSpec, placeIn, waitingSpec } from '../support.mjs';

after(removeTempFolders);

const checksIn = ({ texts }) => JSON.parse(texts.get(CONFIG)).checks;
const readByKit = ({ texts }) => validConfig(withBoard(JSON.parse(texts.get(CONFIG)), BOARD_TO_COME)).checks;
const limitLine = (minutes) => `- A run on this computer may take ${minutes}; past that it is stopped and done once in the cloud (\`checks.localLimitMinutes\`).`;
const NO_LIMIT_LINE = '- A run on this computer has no limit of its own and never moves to the cloud (`checks.localLimitMinutes` is `false`).';
const KITS_OWN_LINE = "- A run on this computer may take 5 minutes, the kit's own limit; past that it is stopped and done once in the cloud.";

for (const { name, spec, limit, line } of [
  { name: '10', spec: limitedSpec(10), limit: 10, line: limitLine('10 minutes') },
  { name: '1', spec: limitedSpec(1), limit: 1, line: limitLine('1 minute') },
  { name: '2.5', spec: limitedSpec(2.5), limit: 2.5, line: limitLine('2.5 minutes') },
  { name: 'false', spec: limitedSpec(false), limit: false, line: NO_LIMIT_LINE },
  { name: '10 in the cloud alone', spec: cloudSpec({ checks: { runOn: 'cloud', localLimitMinutes: 10 }, marked: false }), limit: 10, line: limitLine('10 minutes') },
  { name: '10 before the cloud is set up', spec: waitingSpec({ checks: { localLimitMinutes: 10 } }), limit: 10, line: `${limitLine('10 minutes')} It counts once the cloud is switched on.` },
]) {
  test(`TC-local-limit-01 the limit of a run here reaches the configuration, the record and the pull request: ${name}`, () => {
    const team = proposedTeam(spec);

    assert.equal(checksIn(team).localLimitMinutes, limit);
    assert.equal(readByKit(team).localLimitMinutes, limit);
    assert.equal(team.record.spec.checks.localLimitMinutes, limit);
    assert.equal(placeIn(team.body).at(-1), line);
    assert.equal(placeIn(team.body).filter((said) => said.startsWith('- A run on this computer')).length, 1);
  });
}

test("TC-local-limit-02 the kit's own limit is said and recorded, and not written into the configuration", () => {
  const five = proposedTeam(limitedSpec(5));
  const unasked = proposedTeam(cloudSpec());

  assert.equal(five.texts.get(CONFIG), unasked.texts.get(CONFIG));
  assert.equal('localLimitMinutes' in checksIn(five), false);
  assert.equal(readByKit(five).localLimitMinutes, 5);
  assert.equal(five.record.spec.checks.localLimitMinutes, 5);
  assert.equal(placeIn(five.body).at(-1), KITS_OWN_LINE);
  assert.ok(!unasked.body.includes('A run on this computer'), unasked.body);
});

const BY_KIT = 'team spec: the configuration it gives is refused by the kit: autopilot.config.json: checks.localLimitMinutes must be a number of minutes above 0 or false.';
const ONLY_AWAY = 'team spec: checks.localLimitMinutes is only for checks.runOn cloud or hybrid.';

for (const [name, spec, line] of [
  ...[0, -1, '5', true, null].map((limit) => [JSON.stringify(limit), limitedSpec(limit), BY_KIT]),
  ['10 on this computer', heavySpec({ checks: { runOn: 'local', localLimitMinutes: 10 } }), ONLY_AWAY],
  ...[10, 5].map((limit) => [`${limit} with no choice`, heavySpec({ checks: { localLimitMinutes: limit } }), ONLY_AWAY]),
]) {
  test(`TC-local-limit-03 a limit that does not fit stops the build with one line: ${name}`, () => {
    assertStopped(spec, line);
  });
}

test("the limit of 5 is written for a kit other than the pinned one, and nothing is said of that kit's own", () => {
  const { url } = forkKit();
  const team = proposedTeam(limitedSpec(5, { kit: { source: url, ref: 'v3' } }));

  assert.equal(checksIn(team).localLimitMinutes, 5);
  assert.equal(placeIn(team.body).at(-1), limitLine('5 minutes'));
});

test("a first build that keeps the project's configuration says that the limit is not applied, unless that file holds it", () => {
  const usual = proposedTeam(cloudSpec());
  const said = (limit, changes = {}) => placeIn(proposedTeam(limitedSpec(limit), projectWithConfig(usual, { checks: { ...checksIn(usual), ...changes } })).body);
  const kept = "- The project's own autopilot.config.json is kept, so these are not applied:";

  assert.equal(said(10).at(-1), `${kept} checks.localLimitMinutes: 10.`);
  assert.equal(said(10).length, 3);
  assert.equal(said(10, { localLimitMinutes: 10 }).at(-1), limitLine('10 minutes'));
  assert.equal(said(5).at(-1), KITS_OWN_LINE);
  assert.deepEqual(said(10, { runOn: 'cloud' }), [`${kept} checks.runOn: "hybrid", remote: ${JSON.stringify(REMOTE)}, "local": true on \`gofmt\`, checks.localLimitMinutes: 10.`]);
});
