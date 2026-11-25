import { ghCalls, lines, mergedProject, releaseSource, runSetup, setupEnvironment, specOf, specWithoutBoard, statusesOnBoard, writeModel } from './support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { fakeService } from '../../.kit/kit/scripts/autopilot/test/support/fake-service.mjs';
import { removeTempFolders } from '../support.mjs';

const TITLES = ['Read a CSV file and print its rows', 'Trim the cells', 'Describe the options in the README'];
const LABELS = [['enhancement'], ['enhancement'], ['documentation']];
const SLUGS = ['read-a-csv-file-and-print-its-rows', 'trim-the-cells', 'describe-the-options-in-the-readme'];
const CASES = '## Test cases\n\nTo be written by the test designer before the work.\n';

let source;
let service;

before(() => {
  source = releaseSource('v2');
});
afterEach(() => service?.close());
after(removeTempFolders);

const csvtidyService = () => fakeService({ project: 'csvtidy', githubProject: 7 });

const serviceOf = (prefix) => ({ [`${prefix}_AUTOPILOT_URL`]: service.url, [`${prefix}_AUTOPILOT_TOKEN`]: service.token });

function assertFiled(model, count) {
  assert.deepEqual(model.issues.map(({ number, title, labels }) => [number, title, labels]), TITLES.slice(0, count).map((title, index) => [index + 1, title, LABELS[index]]));
  for (const [index, issue] of model.issues.entries()) {
    assert.ok(issue.body.includes(`Slug: \`${SLUGS[index]}\``), issue.body);
    assert.ok(issue.body.includes(CASES), issue.body);
    assert.ok(issue.body.startsWith('## Goal\n'), issue.body);
  }
}

test('TC-creator-setup-04 files the first tasks in order with one type label each, puts them on the board in Todo and adds their rows at their positions', async () => {
  service = await csvtidyService();
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const fake = setupEnvironment({ labels: ['bug', 'enhancement'] }, serviceOf('CSVTIDY'));

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  const calls = ghCalls(fake.log);
  const labelCreates = calls.filter((call) => call.startsWith('label create'));
  assert.deepEqual(labelCreates.map((call) => call.split(' ')[2]), ['documentation']);
  const created = calls.map((call, at) => [call, at]).filter(([call]) => call.startsWith('issue create'));
  assert.deepEqual(created.map(([call]) => call.match(/--title (.+) --label (\S+)/).slice(1)), TITLES.map((title, index) => [title, LABELS[index][0]]));
  assert.ok(calls.indexOf(labelCreates[0]) < created[0][1]);
  assertFiled(fake.model(), 3);
  assert.deepEqual(calls.filter((call) => call.startsWith('project item-add')).map((call) => call.split('/').pop()), ['1', '2', '3']);
  assert.ok(calls.filter((call) => call.startsWith('project item-add')).every((call) => call.startsWith('project item-add 7 ')));
  assert.deepEqual(statusesOnBoard(fake.model()), [[1, 'Todo'], [2, 'Todo'], [3, 'Todo']]);
  assert.deepEqual(service.state.requests, ['GET /health', ...Array(3).fill('POST /api/roadmap/rows')]);
  assert.deepEqual(service.state.added.map(({ issue, title, position }) => [issue, title, position]), TITLES.map((title, index) => [index + 1, title, index + 1]));
});

test("TC-creator-setup-own-token-01 checks the registration with the project's own token once, then adds the three rows with it", async () => {
  service = await csvtidyService();
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const fake = setupEnvironment({}, serviceOf('CSVTIDY'));

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(service.state.requests, ['GET /health', 'POST /api/roadmap/rows', 'POST /api/roadmap/rows', 'POST /api/roadmap/rows']);
  assert.deepEqual(service.state.authorizations, Array(4).fill(`Bearer ${service.token}`));
  assert.deepEqual(service.state.added.map(({ issue, position }) => [issue, position]), [[1, 1], [2, 2], [3, 3]]);
  const said = lines(result.stdout);
  for (const number of [1, 2, 3]) assert.ok(said.includes(`Added the roadmap row of issue ${number} at position ${number}.`), result.stdout);
});

test('TC-creator-setup-04 a second run after gh refused the third issue files only the third and creates no second board', async () => {
  service = await csvtidyService();
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const fake = setupEnvironment({ labels: ['bug', 'enhancement'], refuseTitles: [TITLES[2]] }, serviceOf('CSVTIDY'));

  const first = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(first.status, 1);
  assert.match(lines(first.stderr).find((line) => line.startsWith('gh ')), /^gh issue create failed: HTTP 502: refused by the test \(firstTasks\[2\]\); the issues filed before it are kept, and a second run files the rest\.$/);
  assertFiled(fake.model(), 2);
  assert.deepEqual(service.state.requests, []);

  const model = fake.model();
  model.refuseTitles = [];
  writeModel(fake, model);
  const before = ghCalls(fake.log).length;
  const second = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(second.status, 0, second.stderr);
  const again = ghCalls(fake.log).slice(before);
  assert.equal(again.filter((call) => call.startsWith('project create')).length, 0);
  assert.equal(again.filter((call) => call.startsWith('pr create')).length, 0);
  assert.equal(again.filter((call) => call.startsWith('label create')).length, 0);
  assert.deepEqual(again.filter((call) => call.startsWith('issue create')).map((call) => call.match(/--title (.+) --label/)[1]), [TITLES[2]]);
  assertFiled(fake.model(), 3);
  assert.deepEqual(Object.keys(fake.model().projects), ['7']);
  assert.deepEqual(statusesOnBoard(fake.model()), [[1, 'Todo'], [2, 'Todo'], [3, 'Todo']]);
  assert.deepEqual(service.state.added.map(({ issue, position }) => [issue, position]), [[1, 1], [2, 2], [3, 3]]);
});

test('TC-creator-setup-04 a project that wants the questions in the chat gets the kit, the board and its issues and no registration', async () => {
  service = await fakeService();
  const { repo } = mergedProject(specWithoutBoard('python-pipeline'));
  const fake = setupEnvironment({}, serviceOf('SALES'));

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  const said = lines(result.stdout);
  assert.ok(said.some((line) => line.startsWith('installed v2: ')), result.stdout);
  assert.ok(said.includes('Created the board: project 7 of example, "Sales pipeline".'), result.stdout);
  assert.deepEqual(said.filter((line) => /autopilot service|register|BotFather|token/i.test(line)).map((line) => line.split(':')[0]), ['The project is not registered in the autopilot service']);
  assert.doesNotMatch(result.stdout, /register\.sh|token\.sh|cloud-logout|GITHUB_PROJECT=/);
  assert.deepEqual(statusesOnBoard(fake.model()), [[1, 'Todo'], [2, 'Todo']]);
  assert.deepEqual(service.state.requests, []);
});
