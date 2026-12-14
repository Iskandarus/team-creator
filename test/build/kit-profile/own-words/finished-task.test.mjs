import { VARIANTS, documentsOf, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionOf } from '../../../support.mjs';
import { lastStep, loopWithRoadmap, otherKit, profileOf } from './support.mjs';

const TEAM = 'docs/workflow/team.md';
const LEADS_COMMIT = "the Lead's last commit on the task's own branch";
const MERGE_BRINGS = 'The merge itself brings the mark, which is in the last commit of the branch.';

const textOf = (team) => [...documentsOf(team).values()].join('\n');

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-other-kit-words-08 a task list with a file is marked by the last commit whatever commands it has, and keeps the row of a roadmap in it, channel ${variant}`, () => {
    const tasks = { files: ['tasks.json'], commands: [{ run: './kit next', held: 'kit' }], words: { done: 'shipped' } };
    const withCommand = teamOn(spec, profileOf({ tasks }));
    const sharing = teamOn(spec, profileOf({ tasks: { files: ['tasks.md', 'tasks/'], words: { done: '[x]' } }, roadmap: { files: ['tasks.md'] } }));

    assert.ok(withCommand.get(TEAM).includes(`${LEADS_COMMIT} marks the task \`shipped\` in the task list, so the owner's merge puts that on \`main\`.`));
    assert.ok(withCommand.get('CLAUDE.md').includes('where its last commit marks the task `shipped` in the task list, opens the pull request'));
    assert.ok(withCommand.get('CLAUDE.md').includes('After the merge it brings the main folder back to `main`.'));
    assert.ok(lastStep(sectionOf(withCommand.get(TEAM), 'The order of a change')).includes(MERGE_BRINGS));
    assert.ok(sharing.get(TEAM).includes(`${LEADS_COMMIT} marks the task \`[x]\` in the task list, so the owner's merge puts that on \`main\`.`));
    assert.ok(sharing.get('CLAUDE.md').includes('where its last commit marks the task `[x]` in the task list, opens the pull request'));
    assert.ok(!textOf(sharing).includes('takes the row'));
    assert.ok(sharing.get(TEAM).includes('It writes no change itself but the test cases and the marks of the task list, and never starts'));
  });

  test(`the documents say who marks a finished task, when, and what a send back undoes, channel ${variant}`, () => {
    const listed = teamOn(spec, loopWithRoadmap());
    const commanded = teamOn(spec, otherKit());
    const decisions = "an agreed case changes only by the owner's decision, which is written beside the case in that file.";

    assert.ok(listed.get('CLAUDE.md').includes('where its last commit marks the task `[x]` in the task list and takes the row of the task out of `tickets/ORDER.md`, opens the pull request'));
    assert.ok(commanded.get('CLAUDE.md').includes('where its last commit takes the row of the task out of `tickets/ORDER.md`, opens the pull request'));
    assert.ok(commanded.get('CLAUDE.md').includes('After the merge it brings the main folder back to `main`, and the task is marked `shipped` in the task list.'));
    assert.ok(lastStep(listed.get(TEAM)).includes(MERGE_BRINGS));
    assert.ok(!commanded.get(TEAM).includes(MERGE_BRINGS));
    assert.ok(listed.get(TEAM).includes('It writes no change itself but the test cases, the marks of the task list and the rows of the roadmap, and never starts'));
    assert.ok(commanded.get(TEAM).includes('It writes no change itself but the test cases and the rows of the roadmap, and never starts'));
    for (const team of [listed, commanded]) {
      assert.ok(team.get(TEAM).includes('When the task is sent back after that commit, the Lead reverts it first.'));
      assert.ok(team.get('CLAUDE.md').includes(decisions));
    }
  });
}
