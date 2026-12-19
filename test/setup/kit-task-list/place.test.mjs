import assert from 'node:assert/strict';
import { test } from 'node:test';
import { storedProfile } from '../../build/example-kits/support.mjs';
import { profileWith } from '../../build/kit-profile/support.mjs';
import { validProfile } from '../../../setup/kit-check/profile/format.mjs';
import { stepsOf, taskListLines } from '../../../setup/install/steps.mjs';

const TITLES = [{ title: 'Read a CSV file' }, { title: 'Trim the cells' }, { title: 'Describe the options' }];
const NUMBERED = ['1. Read a CSV file', '2. Trim the cells', '3. Describe the options'];
const IN_ORDER = 'the owner adds these first tasks there, in this order:';
const TASK_RUN = { run: '/speckit-tasks', held: 'templates/commands/tasks.md' };

function commandKit(tasks) {
  const raw = storedProfile('spec-kit');
  return validProfile({ ...raw, capabilities: { ...raw.capabilities, tasks: { ...raw.capabilities.tasks, ...tasks } } });
}

const linesOf = (profile) => taskListLines(stepsOf({ kit: { profile } }).tasks, TITLES);

test('TC-kit-task-line-01 a command kit names its task file as a file of the kit\'s repository', () => {
  assert.deepEqual(linesOf(validProfile(storedProfile('spec-kit'))), [`The kit keeps its tasks in \`templates/tasks-template.md\` in the kit's repository: ${IN_ORDER}`, ...NUMBERED]);
});

test('TC-kit-task-line-02 a command kit with several task files names each once as a file of the kit\'s repository, in the profile\'s order', () => {
  const profile = commandKit({ files: ['a.md: text - [ ]', 'docs/b.md: text - [ ]', 'a.md: text [x]'] });

  assert.equal(linesOf(profile)[0], `The kit keeps its tasks in \`a.md\` in the kit's repository, \`docs/b.md\` in the kit's repository: ${IN_ORDER}`);
});

test('TC-kit-task-line-03 the line of a copy kit and of a manifest kit still names the task file at its path in the project', () => {
  const manifest = profileWith({ capabilities: { tasks: { files: ['tasks.md: text - [ ]'], commands: [TASK_RUN] } } });
  const raw = storedProfile('spec-kit');
  const copy = validProfile({ ...raw, install: { way: 'copy', files: ['kit/'], into: { from: 'kit/', to: '.kit/' } }, capabilities: { ...raw.capabilities, tasks: { ...raw.capabilities.tasks, files: ['kit/tasks.md: text - [ ]'] } } });

  assert.equal(linesOf(manifest)[0], `The kit keeps its tasks in tasks.md: ${IN_ORDER}`);
  assert.equal(linesOf(copy)[0], `The kit keeps its tasks in .kit/tasks.md: ${IN_ORDER}`);
});

test('TC-kit-task-line-04 the line of a command kit whose task list is kept by its commands names those commands', () => {
  const profile = commandKit({ files: [], commands: [TASK_RUN] });

  assert.deepEqual(linesOf(profile), [`The kit keeps its tasks in the place its own commands read them from, \`/speckit-tasks\`: ${IN_ORDER}`, ...NUMBERED]);
});
