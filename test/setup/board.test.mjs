import { emptyRepo, ghCalls, removeTempFolders, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useConfig } from '../../.kit/kit/scripts/autopilot/config/active.mjs';
import { configOf } from '../../build/render/config.mjs';
import { validSpec } from '../../build/spec/validate.mjs';
import { setUpBoard } from '../../setup/board.mjs';
import { setupState } from '../../setup/state.mjs';
import { setupEnvironment } from './support.mjs';

const STATUSES = ['Backlog', 'Todo', 'In progress', 'In review', 'Ready for test', 'In test', 'Waiting for owner', 'Blocked', 'Done', 'Cancelled'];
const saved = { PATH: process.env.PATH, FAKE_GH_LOG: process.env.FAKE_GH_LOG, FAKE_GH_STATE: process.env.FAKE_GH_STATE };

afterEach(() => {
  useConfig(null);
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});
after(removeTempFolders);

function boardStep(name) {
  const spec = validSpec(specOf(name));
  const fake = setupEnvironment();
  Object.assign(process.env, { PATH: fake.env.PATH, FAKE_GH_LOG: fake.log, FAKE_GH_STATE: fake.state });
  const root = emptyRepo();
  const record = setupState(tempFolder('common-'));
  const said = [];
  const run = () => setUpBoard({ root, raw: configOf(spec).raw, spec, record, say: (line) => said.push(line) });
  return { run, said, fake, fields: () => Object.fromEntries(fake.model().projects[7].fields.map((field) => [field.name, field.options.map((option) => option.name)])) };
}

const VIEW_LINE = /choose its Board layout and group it by Status/;
const TEST_ON_LINE = /In the Fields menu of that view, switch on Test on/;

test('TC-creator-setup-03 creates and links the board once, with the ten statuses in order, Agent from the config and no Test on without testers', () => {
  const { run, said, fake, fields } = boardStep('go-cli');

  const { board } = run();

  assert.equal(board.number, 7);
  const calls = ghCalls(fake.log);
  assert.deepEqual(calls.filter((call) => call.startsWith('project create')), ['project create --owner example --title csvtidy --format json']);
  assert.deepEqual(calls.filter((call) => call.startsWith('project link')), ['project link 7 --owner example --repo example/csvtidy']);
  assert.deepEqual(fields(), { Status: STATUSES, Agent: ['core', 'docs', 'test-designer', 'fixer'] });
  assert.ok(said.some((line) => VIEW_LINE.test(line)), said.join('\n'));
  assert.ok(!said.some((line) => TEST_ON_LINE.test(line)), said.join('\n'));
});

test('TC-creator-setup-03 with testers the board gets Test on and the owner is told to switch it on in the view', () => {
  const { run, said, fields } = boardStep('worked-example');

  run();

  assert.deepEqual(fields(), {
    Status: STATUSES,
    Agent: ['flutter', 'supabase', 'ops', 'design', 'docs', 'test-designer', 'fixer', 'qa-desktop', 'qa-mobile', 'qa-both'],
    'Test on': ['Desktop', 'Mobile', 'Both'],
  });
  assert.ok(said.some((line) => VIEW_LINE.test(line)), said.join('\n'));
  assert.ok(said.some((line) => TEST_ON_LINE.test(line)), said.join('\n'));
});

test('TC-creator-setup-03 a second board step creates no second board and rewrites no field', () => {
  const { run, fake, fields } = boardStep('worked-example');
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
