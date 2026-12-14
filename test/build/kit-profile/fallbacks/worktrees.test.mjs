import { VARIANTS, documentsOf, profileWithout, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionOf } from '../../../support.mjs';

const TEAM = 'docs/workflow/team.md';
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

  test(`the notes of a task in the main checkout are kept out of git and told from those of the task before, channel ${variant}`, () => {
    const team = teamOn(spec, profileWithout(['worktrees']));
    const notes = sectionOf(team.get('.claude/agents/core.md'), 'Task notes');

    assert.ok(notes.includes('add the line `.scratch/` to `.git/info/exclude`'));
    assert.ok(notes.includes("with the name of the task's branch as its first line"));
    assert.ok(notes.includes('Read it first when it names your branch'));
    assert.ok(team.get('.claude/agents/fixer.md').includes("If `.scratch/task-notes.md` names the task's branch in its first line"));
  });
}
