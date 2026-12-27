import { PINNED_TAG, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { proposalBody } from '../../../../build/render/body.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { TEAM, UI, agentsWhere, countOf, ember, kitSectionOf, lantern, proposed, rendered, sectionOf } from '../agents/support.mjs';
import { UX } from '../support.mjs';
import { ANDROID, WAYS, WEB, gap, lanternPlus, ownWay, stub } from './support.mjs';

after(removeTempFolders);

/** The spec UI on a kit with the UX rules of `lantern+` that its own command installs. */
function byCommand() {
  const { source, capabilities } = lanternPlus();
  const { kit, ...spec } = UI(lanternPlus());
  return { ...spec, kit: { source, ref: 'v2', profile: { source, pin: { tag: 'v2' }, install: { way: 'command', run: 'npx lantern@v2 init' }, capabilities } } };
}

const bodyOf = (spec) => proposalBody({ spec, build: { written: [], kept: [] }, form: 'clean', profile: validSpec(spec).kit.profile });

const TEAMS = {
  'a kit without UX rules': () => proposed(UI(ember())),
  'a kit whose rules name no platform': () => proposed(UI(lantern())),
  'the default kit at its pinned tag': () => proposed({ ...UI(), kit: { source: 'https://github.com/Iskandarus/autopilot-kit.git', ref: PINNED_TAG } }),
  'a kit whose files do not stand in the project': () => ({ files: rendered(byCommand()), body: bodyOf(byCommand()) }),
};

for (const [name, teamOf] of Object.entries(TEAMS)) {
  let team;

  before(() => {
    team = teamOf();
  });

  test(`TC-ux-learned-rules-02 every platform gets a page and the project's own way on ${name}`, () => {
    const pages = [...team.files.keys()].filter((path) => path.startsWith('docs/ux/platforms/'));

    assert.deepEqual(pages.sort(), [ANDROID, WEB]);
    for (const [path, platform] of [[ANDROID, 'android'], [WEB, 'web']]) assert.equal(countOf(team.files.get(path), stub(platform)), 1, path);
    const text = team.files.get(TEAM);
    assert.deepEqual([countOf(text, ownWay('web')), countOf(text, ownWay('android')), text.includes("is checked the kit's way")], [1, 1, false]);
    assert.equal(countOf(kitSectionOf(team.body), gap('`web` and `android`')), 1, team.body);
  });
}

test('TC-ux-learned-rules-02 the reviewer reads the ways when the team has no tester', () => {
  const { testers, ...spec } = UI(ember());

  assert.deepEqual(agentsWhere(rendered(spec), (text) => countOf(text, WAYS) === 1), ['reviewer']);
  assert.deepEqual(agentsWhere(rendered(spec), (text) => text.includes('How each platform is checked')), ['reviewer']);
});

test('a platform named like a part of every object is one the kit declares no way for', () => {
  const spec = UI(lanternPlus());
  const files = rendered({ ...spec, ux: { ...UX, platforms: ['web', 'constructor'] } });

  assert.equal(countOf(sectionOf(files.get(TEAM), 'UI tasks'), ownWay('constructor')), 1);
  assert.ok(files.has('docs/ux/platforms/constructor.md'));
});
