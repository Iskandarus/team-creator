import { VARIANTS, documentsOf, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionOf } from '../../../support.mjs';
import { lastStep, profileOf } from './support.mjs';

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
}
