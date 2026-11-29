import { lines, mergedProject, releaseSource, runRegister, runSetup, setupEnvironment, specOf } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { fakeService } from '../../../.kit/kit/scripts/autopilot/test/support/fake-service.mjs';
import { removeTempFolders } from '../../support.mjs';
import { kitSnapshot, tracedCommands, withoutService } from './scripts.mjs';

const BLOCK = ['NAME=book-club \\', 'REPO=example/book-club \\', 'GITHUB_PROJECT=7 \\', 'CLIENT_URL_VARIABLE=BOOKCLUB_AUTOPILOT_URL \\', 'CLIENT_TOKEN_VARIABLE=BOOKCLUB_AUTOPILOT_TOKEN \\', 'bash ../scripts/add-project/register.sh'];
const TOKEN_SH = 'NAME=book-club CLIENT_TOKEN_VARIABLE=BOOKCLUB_AUTOPILOT_TOKEN bash ../scripts/add-project/token.sh';
const LOGOUT = 'python -m autopilot_service cloud-logout --project book-club';
const HEADING = 'The check, with BOOKCLUB_AUTOPILOT_TOKEN:';
const GUIDE = ['@BotFather', 'send /newbot', 'open the new bot and press Start', 'Fine-grained tokens', 'pick example/book-club alone', 'Contents read and write', 'Pull requests read'];
const OTHER = { token: 'reading-list-token', name: 'reading-list', githubProject: 3, polledAt: new Date().toISOString() };

let repo;
let env;
let setupSaid;
let service;

before(async () => {
  const source = releaseSource('v2');
  ({ repo } = mergedProject(specOf('web-front-end')));
  const fake = setupEnvironment({}, { BOOKCLUB_AUTOPILOT_URL: '', BOOKCLUB_AUTOPILOT_TOKEN: '' });
  env = fake.env;
  const setup = await runSetup(repo, env, ['--from', source.url]);
  assert.equal(setup.status, 0, setup.stderr);
  setupSaid = lines(setup.stdout);
});
afterEach(() => service?.close());
after(removeTempFolders);

async function register(variables) {
  const result = await runRegister(repo, { ...env, ...variables });
  const said = lines(result.stdout);
  const at = said.indexOf(HEADING);
  assert.notEqual(at, -1, result.stdout + result.stderr);
  return { status: result.status, stderr: result.stderr, handed: said.slice(0, at), check: said.slice(at + 1) };
}

const fenced = (handed) => {
  const fences = handed.map((line, at) => [line, at]).filter(([line]) => line === '```').map(([, at]) => at);
  return [handed.slice(fences[0] + 1, fences[1]), handed.slice(fences[2] + 1, fences[3])];
};

const standIn = (options = {}) => fakeService({ project: 'book-club', githubProject: 7, otherProjects: [OTHER], ...options });

const variablesOf = (url, token) => ({ BOOKCLUB_AUTOPILOT_URL: url, BOOKCLUB_AUTOPILOT_TOKEN: token });

test('TC-creator-register-01 hands the owner the block with board 7 and the variable names, the guide to the bot and the token, and answers registered for its own token', async () => {
  service = await standIn();

  const { status, handed, check } = await register(variablesOf(service.url, service.token));

  const [block, token] = fenced(handed);
  assert.deepEqual(block, BLOCK);
  assert.deepEqual(token, [TOKEN_SH]);
  assert.equal(handed.filter((line) => line.includes(LOGOUT)).length, 1, handed.join('\n'));
  assert.ok(handed.findIndex((line) => line.includes(LOGOUT)) > handed.indexOf(TOKEN_SH));
  const guide = handed.slice(handed.indexOf("The owner's steps:") + 1).join('\n');
  for (const words of GUIDE) assert.ok(guide.includes(words), words);
  assert.deepEqual(check, ['registered: book-club']);
  assert.equal(status, 0);
  assert.deepEqual(service.state.requests, ['GET /health']);
});

for (const [example, token, line] of [
  ["another project's token", OTHER.token, "This token is not book-club's."],
  ['an unknown token', 'unknown-token', 'book-club is not registered, or this token is wrong.'],
]) {
  test(`TC-creator-register-01 the check answers ${example} as check.sh does, with exit 1`, async () => {
    service = await standIn();

    const { status, check } = await register(variablesOf(service.url, token));

    assert.deepEqual(check, [line]);
    assert.equal(status, 1);
  });
}

test('TC-creator-register-01 the check says the service did not answer when the stand-in is closed, with exit 2', async () => {
  service = await standIn();
  const { url } = service;
  await service.close();

  const { status, check } = await register(variablesOf(url, service.token));

  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.deepEqual(check, [`The service did not answer at ${url}.`]);
  assert.equal(status, 2);
});

test('TC-creator-register-01 the check names the unset token variable in one line and sends no request', async () => {
  service = await standIn();

  const { status, check } = await register(variablesOf(service.url, ''));

  assert.equal(check.length, 1, check.join('\n'));
  assert.match(check[0], /^BOOKCLUB_AUTOPILOT_TOKEN is not set: /);
  assert.doesNotMatch(check[0], /BOOKCLUB_AUTOPILOT_URL/);
  assert.deepEqual(service.state.requests, []);
  assert.equal(status, 1);
});

test('the check of a registered project says when its bot has not polled and when the service holds another board', async () => {
  service = await standIn({ githubProject: 3, polledAt: null });

  const { status, check } = await register(variablesOf(service.url, service.token));

  assert.deepEqual(check, [
    'registered: book-club',
    'The bot has not polled yet: give it a minute after the service starts.',
    'The service holds board 3 for book-club, not 7: set its GITHUB_PROJECT line in .env on the VPS to 7, then run docker compose up -d.',
  ]);
  assert.equal(status, 0);
});

test('the setup of a bot project leaves the rows to the registration and names its step', () => {
  const waiting = setupSaid.filter((line) => line.startsWith("The roadmap rows wait for the project's registration"));

  assert.equal(waiting.length, 1, setupSaid.join('\n'));
  assert.match(waiting[0], /register[\\/]register\.mjs --target .+` hands the owner the block with the board's number and checks it; once BOOKCLUB_AUTOPILOT_URL and BOOKCLUB_AUTOPILOT_TOKEN are set/);
});

test('TC-no-service-access-06 with the service repository out of reach the bot channel hands the block, checks the token and fetches nothing', async () => {
  service = await standIn();
  const kit = kitSnapshot();
  const { trace, variables } = withoutService();

  const { status, stderr, handed, check } = await register({ ...variables, ...variablesOf(service.url, service.token) });

  assert.equal(status, 0);
  assert.equal(stderr, '');
  const [block, token] = fenced(handed);
  assert.deepEqual(block, BLOCK);
  assert.deepEqual(token, [TOKEN_SH]);
  assert.deepEqual(check, ['registered: book-club']);
  assert.deepEqual(service.state.requests, ['GET /health']);
  const commands = tracedCommands(trace);
  assert.ok(commands.some((command) => /\brev-parse\b/.test(command)), commands.join('\n'));
  assert.deepEqual(commands.filter((command) => /\b(init|fetch|clone)\b/.test(command) || command.includes('Iskandarus/autopilot')), []);
  assert.deepEqual(kitSnapshot(), kit);
});

test('TC-register-without-service-01 with the service repository out of reach the step says the service did not answer when the stand-in is closed, with exit 2 and no request', async () => {
  service = await standIn();
  const { url } = service;
  await service.close();

  const { status, handed, check } = await register({ ...withoutService().variables, ...variablesOf(url, service.token) });

  assert.deepEqual(fenced(handed)[0], BLOCK);
  assert.deepEqual(check, [`The service did not answer at ${url}.`]);
  assert.equal(status, 2);
  assert.deepEqual(service.state.requests, []);
});

test('TC-register-without-service-01 with the service repository out of reach the step names the unset token variable, with exit 1 and no request', async () => {
  service = await standIn();

  const { status, handed, check } = await register({ ...withoutService().variables, ...variablesOf(service.url, '') });

  assert.deepEqual(fenced(handed)[0], BLOCK);
  assert.equal(check.length, 1, check.join('\n'));
  assert.match(check[0], /^BOOKCLUB_AUTOPILOT_TOKEN is not set: /);
  assert.equal(status, 1);
  assert.deepEqual(service.state.requests, []);
});

test("TC-register-without-service-01 with the service repository out of reach the step answers another project's token, with exit 1 and one request", async () => {
  service = await standIn();

  const { status, handed, check } = await register({ ...withoutService().variables, ...variablesOf(service.url, OTHER.token) });

  assert.deepEqual(fenced(handed)[0], BLOCK);
  assert.deepEqual(check, ["This token is not book-club's."]);
  assert.equal(status, 1);
  assert.deepEqual(service.state.requests, ['GET /health']);
});
