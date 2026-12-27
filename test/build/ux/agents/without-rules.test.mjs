import { PINNED_TAG, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { proposalBody } from '../../../../build/render/body.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { NONE, PROFILE_LINE, REPORT, TEAM, UI, UI_AGENTS, agentsWhere, countOf, ember, frontOf, kitSectionOf, lantern, proposed, rendered, ruleLines, sectionOf } from './support.mjs';

after(removeTempFolders);

/** The spec UI on a kit with the UX rules of `lantern` that its own command installs. */
function byCommand() {
  const { source, capabilities } = lantern();
  const profile = { source, pin: { tag: 'v2' }, install: { way: 'command', run: 'npx lantern@v2 init' }, capabilities };
  const { kit, ...spec } = UI(lantern());
  return { ...spec, kit: { source, ref: 'v2', profile } };
}

function renderedWithBody(spec) {
  const valid = validSpec(spec);
  return { files: rendered(spec), body: proposalBody({ spec, build: { written: [], kept: [] }, form: 'clean', profile: valid.kit.profile }) };
}

const TEAMS = {
  'a kit that declares none': () => proposed(UI(ember())),
  'the default kit at its pinned tag': () => proposed({ ...UI(), kit: { source: 'https://github.com/Iskandarus/autopilot-kit.git', ref: PINNED_TAG } }),
  'a kit whose rules do not stand in the project': () => renderedWithBody(byCommand()),
};

for (const [name, teamOf] of Object.entries(TEAMS)) {
  let team;

  before(() => {
    team = teamOf();
  });

  test(`TC-ux-in-agents-02 no agent is given UX rules on ${name}`, () => {
    assert.deepEqual(agentsWhere(team.files, (text) => frontOf(text).some((line) => line.startsWith('skills'))), []);
    assert.deepEqual(agentsWhere(team.files, (text) => ruleLines(text).length > 0 || text.includes('screen-care')), []);
  });

  test(`TC-ux-in-agents-02 the same agents read the profile and the team has its UX report on ${name}`, () => {
    assert.deepEqual(agentsWhere(team.files, (text) => countOf(text, PROFILE_LINE) === 1).sort(), [...UI_AGENTS].sort());
    assert.deepEqual(agentsWhere(team.files, (text) => text.includes('docs/ux/profile.md')).sort(), [...UI_AGENTS].sort());
    assert.ok(sectionOf(team.files.get(TEAM), 'UI tasks').includes(REPORT));
  });

  test(`TC-ux-in-agents-02 the pull request says once that the kit declares none on ${name}`, () => {
    assert.equal(countOf(kitSectionOf(team.body), NONE), 1, team.body);
    assert.equal(countOf(team.body, NONE), 1);
  });
}

test('TC-ux-in-agents-02 the pull request says no such thing of a kit that declares them', () => {
  assert.equal(proposed(UI(lantern())).body.includes('declares no UX rules'), false);
});
