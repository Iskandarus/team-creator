import { agentsOf, defaultTeams, pathOf, timesIn, withTester } from './support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../setup/kit-check/profile/shipped.mjs';
import { shippedProfile as rawProfile } from '../../setup/kit-profile/support.mjs';
import { sectionOf } from '../../support.mjs';
import { OF_ITS_OWN, differing, profileWith, profileWithout, teamOn } from '../kit-profile/support.mjs';

const RULE = '.claude/skills/autopilot/references/quality.md: text Fix or known limit';
const SENTENCE = 'Name the part of the rule (1 data lost or damaged, 2 visible or in the way, 3 rare and the user can put it right in a few steps) for each finding or gap, or `none` when it is no fault; the rule is in `references/quality.md` of the autopilot skill.';

const sectionFor = (name, spec) => {
  if (name === 'reviewer') return 'Severity';
  if (name === 'test-designer') return 'Return, per issue';
  return spec.testers.some((tester) => tester.name === name) ? 'Report' : null;
};

test('TC-rule-part-01 the reviewer, the test designer and the testers alone are asked for the part of the rule', () => {
  const seen = { Severity: 0, 'Return, per issue': 0, Report: 0, none: 0 };
  for (const { path, spec, team } of defaultTeams()) {
    for (const [name, text] of agentsOf(team)) {
      const section = sectionFor(name, spec);
      seen[section ?? 'none'] += 1;
      assert.equal(timesIn(text, SENTENCE), section === null ? 0 : 1, `${path} ${name}`);
      if (section !== null) assert.ok(sectionOf(text, section).trimEnd().endsWith(SENTENCE), `${path} ${name}`);
    }
    assert.deepEqual([...team].filter(([file, text]) => !file.startsWith('.claude/agents/') && text.includes('part of the rule')).map(([file]) => file), [], path);
  }
  assert.deepEqual(seen, { Severity: 9, 'Return, per issue': 9, Report: 9, none: 42 });
});

function reviewWithoutRule() {
  const { review } = rawProfile().capabilities;
  return profileWith({ capabilities: { review: { ...review, files: (review.files ?? []).filter((item) => item !== RULE) } } });
}

const KITS = { '(a) whose review does not name it': reviewWithoutRule, '(b) without a review': () => profileWithout(['review']), '(c) with a review of its own': () => profileWith({ capabilities: { review: OF_ITS_OWN } }) };

for (const [kit, profile] of Object.entries(KITS)) {
  test(`TC-rule-part-02 no file of a team names the part of the rule on a kit ${kit}`, () => {
    const team = teamOn(withTester(), profile());

    assert.deepEqual([...team].filter(([, text]) => text.includes('part of the rule')).map(([path]) => path), []);
    if (!kit.startsWith('(a)')) return;
    assert.deepEqual(differing(team, teamOn(withTester(), shippedProfile())).sort(), ['qa-desktop', 'reviewer', 'test-designer'].map(pathOf));
  });
}
