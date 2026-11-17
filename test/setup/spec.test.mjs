import { emptyRepo, removeTempFolders, runBuild, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { validSpec } from '../../build/spec/validate.mjs';
import { SpecError } from '../../build/spec/fields.mjs';

after(removeTempFolders);

const refusal = (spec) => {
  try {
    validSpec(spec);
  } catch (error) {
    if (error instanceof SpecError) return error.message;
    throw error;
  }
  return null;
};

const withTasks = (firstTasks) => ({ ...specOf('go-cli'), firstTasks });

test('TC-creator-setup-04 the spec keeps the first tasks in the owner\'s order, each with its type and a slug', () => {
  const { firstTasks } = validSpec(specOf('go-cli'));

  assert.deepEqual(firstTasks.map(({ title, type, slug }) => [title, type, slug]), [
    ['Read a CSV file and print its rows', 'enhancement', 'read-a-csv-file-and-print-its-rows'],
    ['Trim the cells', 'enhancement', 'trim-the-cells'],
    ['Describe the options in the README', 'documentation', 'describe-the-options-in-the-readme'],
  ]);
});

for (const [name, firstTasks, line] of [
  ['a type that is not a label of the kit', [{ title: 'Trim the cells', type: 'feature' }], 'team spec: firstTasks[0].type must be one of enhancement, bug, documentation.'],
  ['a title twice', [{ title: 'Trim the cells', type: 'enhancement' }, { title: 'Trim the cells', type: 'bug' }], 'team spec: firstTasks[1].title repeats the title of firstTasks[0].'],
  ['a title gh cannot take on Windows', [{ title: 'Trim & fix the cells', type: 'enhancement' }], 'team spec: firstTasks[0].title holds a character gh cannot take on Windows: one of " % ^ & | < >.'],
  ['a field it does not know', [{ title: 'Trim the cells', type: 'enhancement', labels: ['bug'] }], 'team spec: firstTasks[0].labels is not a field.'],
  ['a title with no Latin word and no slug', [{ title: '!!!', type: 'enhancement' }], 'team spec: firstTasks[0].slug must be a lowercase name of at most 40 characters; give one when the title has no Latin word.'],
]) {
  test(`TC-creator-setup-04 the spec refuses a first task with ${name}`, () => {
    assert.equal(refusal(withTasks(firstTasks)), line);
  });
}

test('the spec refuses a board owner gh cannot take on Windows', () => {
  const spec = specOf('go-cli');

  assert.equal(refusal({ ...spec, project: { ...spec.project, board: { owner: 'a&b' } } }), 'team spec: project.board.owner must be a GitHub account name.');
});

test('TC-creator-setup-04 a long title gets a slug cut at a word', () => {
  const [task] = validSpec(withTasks([{ title: 'Read every CSV file of a folder and print the rows of each one', type: 'enhancement' }])).firstTasks;

  assert.equal(task.slug, 'read-every-csv-file-of-a-folder-and');
});

test('TC-creator-setup-01 the build leaves the board number out of the configuration until the board exists', () => {
  const spec = specOf('go-cli');
  delete spec.project.board.number;
  const repo = emptyRepo();

  const built = runBuild(spec, repo);

  assert.equal(built.status, 0, built.stderr);
  const config = JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8'));
  assert.deepEqual(config.project, { owner: 'example' });
  assert.equal(config.testers, undefined);
});

test('TC-creator-setup-03 the build names the testers of the spec in the configuration by their group', () => {
  const repo = emptyRepo();

  assert.equal(runBuild(specOf('worked-example'), repo).status, 0);

  const config = JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8'));
  assert.deepEqual(Object.fromEntries(Object.entries(config.testers).map(([group, { agent }]) => [group, agent])), { desktop: 'qa-desktop', mobile: 'qa-mobile' });
});
