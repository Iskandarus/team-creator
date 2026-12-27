import { agentsIn, removeTempFolders } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { AUTOPILOT, REPORT, TEAM, TESTERS, UI, agentPath, built, countOf, lantern, sectionOf } from './support.mjs';

after(removeTempFolders);

const DONE = 'A UI task also needs its UX report, with no rule at `fail`.';
const FROM_CODE = 'You write the UX report from the code: a rule that needs a running app is `not checked`, with that reason.';
const RULES = 'the UX rules of `.claude/skills/screen-care/SKILL.md` and the 3 main scenarios of `docs/ux/profile.md` on each platform';

const textIn = (repo, path) => readFileSync(join(repo, path), 'utf8');

test('TC-ux-in-agents-04 the tester writes the UX report, and a UI task is not done while a rule fails', () => {
  const repo = built(UI(lantern()));

  for (const path of [TESTERS, agentPath('qa-browser')]) {
    const text = textIn(repo, path);
    assert.equal(countOf(text, REPORT), 1, path);
    assert.ok(text.includes(RULES), path);
  }
  const reviewer = textIn(repo, agentPath('reviewer'));
  assert.equal(reviewer.includes('UX report'), false);
  assert.ok(sectionOf(textIn(repo, AUTOPILOT), 'Done').includes(DONE));
  const section = sectionOf(textIn(repo, TEAM), 'UI tasks');
  assert.ok(section.includes('`qa-browser`') && section.includes(RULES), section);
  assert.match(section, /not done while a rule is at `fail`[^\n]*`not checked` with a reason does not hold it back/);
});

const { testers, ...noTester } = UI(lantern());
const WITHOUT_TESTER = [['a spec without testers', noTester], ['a kit that lacks testers', UI(lantern({ testers: 'lacks' }))]];

for (const [name, spec] of WITHOUT_TESTER) {
  test(`TC-ux-in-agents-04 the reviewer writes the UX report from the code on ${name}, and no agent is added for it`, () => {
    const repo = built(spec);

    const reviewer = textIn(repo, agentPath('reviewer'));
    assert.deepEqual([countOf(reviewer, REPORT), countOf(reviewer, FROM_CODE)], [1, 1]);
    assert.ok(reviewer.includes(RULES));
    const section = sectionOf(textIn(repo, TEAM), 'UI tasks');
    assert.match(section, /`reviewer` writes the UX report/);
    assert.ok(sectionOf(textIn(repo, AUTOPILOT), 'Done').includes(DONE));
    assert.ok(sectionOf(textIn(repo, AUTOPILOT), 'The light path').includes('A UI task gets the reviewer whatever its size'));
    assert.deepEqual(agentsIn(repo), ['design', 'fixer', 'ops', 'reviewer', 'test-designer', 'web']);
  });
}
