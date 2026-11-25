import { ghCalls, lines, mergedProject, releaseSource, runSetup, setupEnvironment, specOf, specWithoutBoard, statusesOnBoard } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { fakeService } from '../../../.kit/kit/scripts/autopilot/test/support/fake-service.mjs';
import { removeTempFolders } from '../../support.mjs';

const SALES = { token: 'sales-token', name: 'sales', githubProject: 3 };
const ROW = 'POST /api/roadmap/rows';
const ADDED = [[1, 1], [2, 2], [3, 3]];

let source;
let service;

before(() => {
  source = releaseSource('v2');
});
afterEach(() => service?.close());
after(removeTempFolders);

const standIn = (options = {}) => fakeService({ project: 'csvtidy', githubProject: 7, otherProjects: [SALES], ...options });

const variablesOf = (url, token) => ({ CSVTIDY_AUTOPILOT_URL: url, CSVTIDY_AUTOPILOT_TOKEN: token });

const addedRows = () => service.state.added.map(({ issue, position }) => [issue, position]);

const beginsALine = (text, line) => lines(text).some((said) => said.startsWith(line));

function setUpProject() {
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const fake = setupEnvironment({ labels: ['bug', 'enhancement', 'documentation'] });
  return { repo, fake, run: (variables) => runSetup(repo, { ...fake.env, ...variables }, ['--from', source.url]) };
}

test("TC-creator-setup-own-token-02 refuses another project's token before the first row and posts nothing", async () => {
  service = await standIn();
  const { fake, run } = setUpProject();

  const result = await run(variablesOf(service.url, SALES.token));

  assert.equal(result.status, 1);
  assert.ok(beginsALine(result.stderr, "This token is not csvtidy's."), result.stderr);
  assert.deepEqual(service.state.requests, ['GET /health']);
  assert.deepEqual(service.state.added, []);
  assert.deepEqual(fake.model().issues.map(({ number }) => number), [1, 2, 3]);
  assert.ok(!(result.stdout + result.stderr).includes(SALES.token), result.stderr);
  assert.deepEqual(statusesOnBoard(fake.model()), [[1, 'Todo'], [2, 'Todo'], [3, 'Todo']]);
});

test('TC-creator-setup-own-token-03 an unknown token posts no row and says the check line', async () => {
  service = await standIn();
  const { run } = setUpProject();

  const result = await run(variablesOf(service.url, 'unknown-token'));

  assert.equal(result.status, 1);
  assert.ok(beginsALine(result.stderr, 'csvtidy is not registered, or this token is wrong.'), result.stderr);
  assert.deepEqual(service.state.requests, ['GET /health']);
  assert.deepEqual(service.state.added, []);
});

test('TC-creator-setup-own-token-03 a closed service posts no row and says it did not answer', async () => {
  service = await standIn();
  const { url, token } = service;
  await service.close();
  const { run } = setUpProject();

  const result = await run(variablesOf(url, token));

  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(result.status, 1);
  assert.ok(beginsALine(result.stderr, `The service did not answer at ${url}.`), result.stderr);
  assert.deepEqual(service.state.requests, []);
  assert.deepEqual(service.state.added, []);
});

test('TC-creator-setup-own-token-04 after the refusal the own token adds the rows, and a run with every row recorded sends nothing', async () => {
  service = await standIn();
  const { fake, run } = setUpProject();
  const refused = await run(variablesOf(service.url, SALES.token));
  assert.equal(refused.status, 1);
  const callsBefore = ghCalls(fake.log).length;
  const requestsBefore = service.state.requests.length;

  const second = await run(variablesOf(service.url, service.token));

  assert.equal(second.status, 0, second.stderr);
  const again = ghCalls(fake.log).slice(callsBefore);
  assert.equal(again.filter((call) => call.startsWith('issue create')).length, 0);
  assert.equal(again.filter((call) => call.startsWith('project create')).length, 0);
  assert.deepEqual(service.state.requests.slice(requestsBefore), ['GET /health', ROW, ROW, ROW]);
  assert.deepEqual(addedRows(), ADDED);

  const requestsAfter = service.state.requests.length;
  const third = await run(variablesOf(service.url, service.token));

  assert.equal(third.status, 0, third.stderr);
  assert.equal(service.state.requests.length, requestsAfter, service.state.requests.join(', '));
});

test('TC-creator-setup-own-token-05 the own token posts the rows and says the check warnings of a bot not polled and another board', async () => {
  service = await standIn({ polledAt: null, githubProject: 3 });
  const { run } = setUpProject();

  const result = await run(variablesOf(service.url, service.token));

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(addedRows(), ADDED);
  const said = lines(result.stdout);
  assert.ok(said.includes('The bot has not polled yet: give it a minute after the service starts.'), result.stdout);
  assert.ok(said.includes('The service holds board 3 for csvtidy, not 7: set its GITHUB_PROJECT line in .env on the VPS to 7, then run docker compose up -d.'), result.stdout);
});
