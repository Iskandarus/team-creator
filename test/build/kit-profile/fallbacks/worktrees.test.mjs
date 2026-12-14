import { OF_ITS_OWN, VARIANTS, documentsOf, profileWith, profileWithout, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { sectionOf } from '../../../support.mjs';

const TEAM = 'docs/workflow/team.md';
const LEFT_OUT = 'When it does not, leave the file out of every commit and say so in the hand-back';
const IN_MAIN = 'in the main checkout on the branch the main chat names';

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-kit-fallbacks-02 a team without worktrees works in the main checkout, one task at a time, channel ${variant}`, () => {
    const team = teamOn(spec, profileWithout(['worktrees']));
    const agent = (name) => team.get(`.claude/agents/${name}.md`);

    const named = [...documentsOf(team)].flatMap(([path, text]) => ['worktree', '--no-track', '../csvtidy-wt'].filter((name) => text.toLowerCase().includes(name)).map((name) => `${path} ${name}`));
    assert.deepEqual(named, []);
    assert.ok(team.get(TEAM).includes('Tasks run one at a time in the main checkout, each on its own branch; the next one starts when the one before has left it.'));
    for (const text of ['Several tasks run at once', 'at most three authors']) assert.ok(!team.get(TEAM).includes(text), text);
    for (const name of ['core', 'fixer']) {
      assert.ok(agent(name).includes(IN_MAIN), name);
      for (const text of ['Never edit the main folder', 'Never touch the main folder', 'edit the main folder']) assert.ok(!agent(name).includes(text), `${name}: ${text}`);
    }
    assert.ok(agent('qa-desktop').includes('you test in your own QA folder, never in the main folder.'));
  });

  test(`TC-kit-fallbacks-07 the main chat keeps the notes out of git and each branch has its own, channel ${variant}`, () => {
    const team = teamOn(spec, profileWithout(['worktrees']));
    const agents = [...team].filter(([path]) => path.startsWith('.claude/agents/'));
    const step = sectionOf(team.get(TEAM), 'One task at a time').split('\n').find((line) => line.includes('`git rev-parse --git-path info/exclude`'));
    const notesNamed = [...documentsOf(team)].flatMap(([path, text]) => [...text.matchAll(/[\w./<>-]*task-notes[\w<>-]*(?:\.md)?/g)].map(([name]) => `${path} ${name}`));

    assert.deepEqual(agents.filter(([, text]) => text.includes('info/exclude')).map(([path]) => path), []);
    assert.match(step ?? '', /^Before the first task the main chat /);
    for (const name of ['core', 'fixer']) assert.ok(team.get(`.claude/agents/${name}.md`).includes("`<slug>` being the one of the task's branch"), name);
    assert.deepEqual([...new Set(notesNamed)].sort(), ['core', 'docs', 'fixer', 'reviewer'].map((name) => `.claude/agents/${name}.md .scratch/task-notes-<slug>.md`));
  });

  test(`the author of a team without worktrees checks that its notes are ignored and reports when they are not, channel ${variant}`, () => {
    const notes = sectionOf(teamOn(spec, profileWithout(['worktrees'])).get('.claude/agents/core.md'), 'Task notes');

    for (const text of ['check that `git check-ignore .scratch/task-notes-<slug>.md` prints it', LEFT_OUT, 'Read it first when it exists']) assert.ok(notes.includes(text), text);
  });

  test(`the Lead clears the main checkout before the relay of a team without worktrees starts, channel ${variant}`, () => {
    const relay = (lacked) => teamOn(spec, profileWithout(lacked)).get('docs/workflow/autopilot/relay.md');

    assert.ok(relay(['worktrees', 'ownerQuestions']).includes("so the Lead first commits what a task left there on that task's branch, unfinished work too, and brings the folder back to `main`."));
    assert.ok(!relay(['ownerQuestions']).includes('unfinished work'));
  });

  test(`a kit with worktrees of its own keeps the notes out of git by the same two steps, channel ${variant}`, () => {
    const team = teamOn(spec, profileWith({ capabilities: { worktrees: OF_ITS_OWN } }));
    const notes = sectionOf(team.get('.claude/agents/core.md'), 'Task notes');

    for (const text of ['`<worktree>/.scratch/task-notes.md`', 'check that `git check-ignore .scratch/task-notes.md` prints it', LEFT_OUT]) assert.ok(notes.includes(text), text);
    assert.ok(!notes.includes('is excluded from git'));
    assert.ok(sectionOf(team.get(TEAM), 'Worktrees and parallel work').includes('`git rev-parse --git-path info/exclude`'));
    assert.ok(!teamOn(spec, shippedProfile()).get(TEAM).includes('info/exclude'));
  });
}
