import { VARIANTS, deadLinks, differing, emptySections, profileWithout, scan, teamOn, unfilled } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { CAPABILITIES, CORE, itemsOf } from '../../../../setup/kit-check/profile/capabilities.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { CLONE } from '../../../support.mjs';
import { SPECS } from '../default-team.mjs';
import { NAMES } from '../names.mjs';

const { capabilities } = shippedProfile();
const UNNAMED = 'cloudChecks';
const OPTIONAL = CAPABILITIES.filter((key) => !CORE.includes(key) && key !== UNNAMED && itemsOf(capabilities[key]).length > 0);
const PAIRS = OPTIONAL.flatMap((key, index) => OPTIONAL.slice(index + 1).map((other) => [key, other]));

const wholeness = (team) => [...deadLinks(team).map((link) => `dead link ${link}`), ...emptySections(team).map((section) => `empty section ${section}`), ...unfilled(team).map((line) => `unfilled ${line}`)];
const without = (lacked, faults) => faults.map((fault) => `without ${lacked.join(', ')}: ${fault}`);

test('TC-kit-fallbacks-04 the names list speaks of every optional capability the default kit has', () => {
  assert.equal(OPTIONAL.length, 12);
  assert.equal(PAIRS.length, 66);
  assert.deepEqual(Object.keys(NAMES).sort(), [...OPTIONAL].sort());
});

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-kit-fallbacks-04 the documents of a team are whole and name nothing missing, without each two optional capabilities and without all, channel ${variant}`, () => {
    const faults = [...PAIRS, OPTIONAL].flatMap((lacked) => {
      const profile = profileWithout(lacked);
      const team = teamOn(spec, profile);
      return without(lacked, [...lacked.flatMap((key) => scan(team, key, spec, profile)), ...wholeness(team)]);
    });

    assert.deepEqual(faults, []);
  });
}

test('the documents name nothing of the checks in the cloud the default kit has, so a kit without them gets the same team', () => {
  assert.ok(itemsOf(capabilities[UNNAMED]).length > 0);
  for (const spec of Object.values(VARIANTS)) assert.deepEqual(differing(teamOn(spec, profileWithout([UNNAMED])), teamOn(spec, shippedProfile())), []);
});

test('the documents of every model spec and recorded run are whole without each optional capability and without all', () => {
  const faults = SPECS.flatMap((path) => {
    const spec = validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8')));
    return [...OPTIONAL.map((key) => [key]), OPTIONAL].flatMap((lacked) => without(lacked, wholeness(teamOn(spec, profileWithout(lacked)))).map((fault) => `${path} ${fault}`));
  });

  assert.deepEqual(faults, []);
});

test('the checks of whole documents find an empty section, a dead link and a value not given', () => {
  const path = 'docs/workflow/team.md';
  const team = (text) => new Map([[path, text]]);

  assert.deepEqual(emptySections(team('# The team\n\n## One\n\n### Two\n\ntext\n\n## Three\n\n## Four\n')), [`${path} ## Three`, `${path} ## Four`]);
  assert.deepEqual(deadLinks(team('[gone](gone.md), [read](../../README.md)\n')), [`${path} -> gone.md`]);
  assert.deepEqual(unfilled(team('Run undefined.\nRun {{it}}.\nRun: .\nRun it.\n')), [`${path}: Run undefined.`, `${path}: Run {{it}}.`, `${path}: Run: .`]);
});
