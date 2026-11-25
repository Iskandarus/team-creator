import { STATUSES, TEST_ON_LINE, VIEW_LINE, boardStep, ghCalls, removeTempFolders, restoreEnvironment, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

afterEach(restoreEnvironment);
after(removeTempFolders);

test('TC-creator-setup-03 creates and links the board once, with the ten statuses in order, Agent from the config and no Test on without testers', () => {
  const { run, said, fake, fields } = boardStep(specOf('go-cli'));

  const { board } = run();

  assert.equal(board.number, 7);
  const calls = ghCalls(fake.log);
  assert.deepEqual(calls.filter((call) => call.startsWith('project create')), ['project create --owner example --title csvtidy --format json']);
  assert.deepEqual(calls.filter((call) => call.startsWith('project link')), ['project link 7 --owner example --repo example/csvtidy']);
  assert.deepEqual(fields(), { Status: STATUSES, Agent: ['core', 'docs', 'test-designer', 'fixer'] });
  assert.ok(said.includes(`Set the Status options of the board to ${STATUSES.join(', ')}, in place of Todo, In Progress, Done.`), said.join('\n'));
  assert.ok(said.some((line) => VIEW_LINE.test(line)), said.join('\n'));
  assert.ok(!said.some((line) => TEST_ON_LINE.test(line)), said.join('\n'));
});

test('TC-creator-setup-03 with testers the board gets Test on and the owner is told to switch it on in the view', () => {
  const { run, said, fields } = boardStep(specOf('worked-example'));

  run();

  assert.deepEqual(fields(), {
    Status: STATUSES,
    Agent: ['flutter', 'supabase', 'ops', 'design', 'docs', 'test-designer', 'fixer', 'qa-desktop', 'qa-mobile', 'qa-both'],
    'Test on': ['Desktop', 'Mobile', 'Both'],
  });
  assert.ok(said.some((line) => VIEW_LINE.test(line)), said.join('\n'));
  assert.ok(said.some((line) => /In the Fields menu of that view, switch on Test on/.test(line)), said.join('\n'));
});

test('TC-creator-setup-03 a second board step creates no second board and rewrites no field', () => {
  const { run, fake, fields } = boardStep(specOf('worked-example'));
  run();
  const first = fields();

  run();

  const calls = ghCalls(fake.log);
  assert.equal(calls.filter((call) => call.startsWith('project create')).length, 1);
  assert.equal(calls.filter((call) => call.startsWith('project link')).length, 1);
  assert.deepEqual(Object.keys(fake.model().projects), ['7']);
  assert.equal(fake.model().rewrites, 1);
  assert.deepEqual(fields(), first);
});
