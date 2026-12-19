import { CLONE, sectionOf, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { proposalBody } from '../../../build/render/body.mjs';
import { LANGUAGE_ASIDE, teamFiles } from '../../../build/render/files.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { shippedProfile as rawProfile } from '../../setup/kit-profile/support.mjs';
import { EXAMPLES, storedProfile } from '../example-kits/support.mjs';
import { SPECS, recordedHashes, teamHashes } from '../kit-profile/default-team.mjs';
import { VARIANTS, differing, profileWith, profileWithout, teamOn } from '../kit-profile/support.mjs';

const HEADING = 'Kit files';
const LOCK = 'autopilot-kit.lock.json';
const RULED = ['CLAUDE.md', LANGUAGE_ASIDE];
const PINS = { 'spec-kit': 'v1.5.1', 'bmad-method': 'v7.2.1' };
const TWO_WAYS = ["the project's task, which moves the behaviour out of the kit into the project's own files and leaves the kit file as the kit ships it", 'Editing a kit file in the project is neither'];

const readSpec = (path) => validSpec(JSON.parse(readFileSync(join(CLONE, path), 'utf8')));
const asideLine = (profile) => proposalBody({ spec: specOf('go-cli'), build: { written: [LANGUAGE_ASIDE], kept: ['CLAUDE.md'] }, form: 'clean', profile }).split('\n').find((line) => line.startsWith('The project keeps its own `CLAUDE.md`'));

for (const name of EXAMPLES) {
  test(`TC-kit-file-rule-03 the rule on kit files is true for the kit of the example ${name}`, () => {
    const raw = storedProfile(name);
    const profile = validProfile(raw);

    const team = teamOn(VARIANTS.chat, profile);

    const sections = RULED.map((path) => sectionOf(team.get(path), HEADING).trim());
    assert.deepEqual([...team].filter(([, text]) => text.includes(LOCK)).map(([path]) => path), []);
    if (raw.capabilities.update === 'lacks') {
      assert.deepEqual(sections, ['', '']);
      assert.ok(team.get(LANGUAGE_ASIDE).startsWith('# The language rules of the team\n'));
      assert.ok(!asideLine(profile).includes(HEADING));
      return;
    }
    const [section] = sections;
    assert.equal(sections[1], section);
    for (const words of [`\`${raw.source}\``, `\`${PINS[name]}\``, 'a kit task', ...TWO_WAYS]) assert.ok(section.includes(words), words);
    assert.ok(!section.includes('refuses'));
    assert.ok(asideLine(profile).includes(HEADING));
  });
}

test("the words on the lock are said only of a kit whose update is the default kit's, at that kit's own path", () => {
  const { update } = rawProfile().capabilities;
  const own = { commands: [{ run: './kit upgrade', held: 'kit.sh' }] };
  const sectionOn = (profile) => sectionOf(teamFiles(VARIANTS.bot, { profile }).get('CLAUDE.md'), HEADING);

  assert.ok(sectionOn(profileWith({ capabilities: { update } })).includes(LOCK));
  assert.ok(!sectionOn(profileWith({ capabilities: { update: own } })).includes(LOCK));
  assert.equal(sectionOn(profileWith({ capabilities: { update: 'lacks' }, atStart: update.files })), '');
});

test('a team on a fork named with no profile sends a kit task to the fork and not to the default kit', () => {
  const source = 'https://example.com/fork.git';

  const section = sectionOf(teamFiles(validSpec({ ...specOf('go-cli'), kit: { source, ref: 'v3' } })).get('CLAUDE.md'), HEADING);

  assert.ok(section.includes(`a kit task, made in \`${source}\``), section);
  assert.ok(section.includes(LOCK));
  assert.ok(!section.includes('Iskandarus'));
});

test('with a regression rule too, the title and the first line of the aside name all three, and the Regression section stays last', () => {
  const spec = validSpec({ ...specOf('go-cli'), regression: { kind: 'touched-before-merge' } });

  const aside = teamFiles(spec, { aside: true }).get(LANGUAGE_ASIDE);

  assert.ok(aside.startsWith('# The language, regression and kit file rules of the team\n'));
  assert.ok(aside.includes("so the team's language rules, its regression rule and its rule on kit files hold here."));
  assert.deepEqual(aside.split('\n').filter((line) => line.startsWith('## ')), ['## Language', `## ${HEADING}`, '## Regression']);
});

test('TC-kit-file-rule-05 the rule moves CLAUDE.md and .claude/CLAUDE.md of every default team and no other file, and the record holds them', () => {
  const hashes = teamHashes();

  assert.deepEqual(hashes, recordedHashes());
  for (const path of SPECS) {
    const spec = readSpec(path);
    const without = teamOn(spec, profileWithout(['update']));
    assert.deepEqual(differing(teamFiles(spec, { aside: true }), without).sort(), [...RULED].sort(), path);
  }
});
