import { ghCalls, git, lines, mergedProject, releaseSource, runRegister, runSetup, setupEnvironment, specOf, specWithoutBoard } from '../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { after, afterEach, test } from 'node:test';
import { fakeService } from '../../../.kit/kit/scripts/autopilot/test/support/fake-service.mjs';
import { SPEC_COPY } from '../../../build/build.mjs';
import { looksSecret } from '../../../build/spec/refuse/secrets.mjs';
import { commonDir, filesUnder, removeTempFolders, tempFolder } from '../../support.mjs';

const API_TOKEN = '3f9a'.repeat(16);
const GH_TOKEN = `ghp_${'A1b2C3d4E5'.repeat(3)}F6g7H8`;
const BOT_TOKEN = `123456789:AA${'Bc1D'.repeat(8)}e`;
const SECRETS = [API_TOKEN, GH_TOKEN].flatMap((secret) => [secret, secret.slice(0, 12), secret.slice(-12)]);
const READS = fileURLToPath(new URL('./reads.mjs', import.meta.url));
const HEADING = 'The check, with BOOKCLUB_AUTOPILOT_TOKEN:';
const SHOWS_TOKEN = /^auth token\b|^auth status\b.*(\s-t\b|--show-token)|--show-token/;

let service;

afterEach(() => service?.close());
after(removeTempFolders);

/** The project with an ignored .env that holds both values, the way a real one would. */
function projectWithDotEnv() {
  const project = mergedProject(specWithoutBoard('web-front-end'));
  writeFileSync(join(project.repo, '.gitignore'), '.env\n');
  git(['add', '.gitignore'], project.repo);
  git(['commit', '-q', '-m', 'Ignore the local environment file'], project.repo);
  writeFileSync(join(project.repo, '.env'), `GH_TOKEN=${GH_TOKEN}\nBOOKCLUB_AUTOPILOT_TOKEN=${API_TOKEN}\n`);
  return project;
}

function readsProbe() {
  const log = join(tempFolder('reads-'), 'reads.log');
  writeFileSync(log, '');
  return { log, env: { NODE_OPTIONS: `--import=${pathToFileURL(READS).href}`, READS_LOG: log }, read: () => readFileSync(log, 'utf8') };
}

function probeCatchesARead(repo, probe) {
  const reader = "import { readFileSync } from 'node:fs'; readFileSync(process.argv[1]);";
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', reader, join(repo, '.env')], { env: { ...process.env, ...probe.env }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(probe.read(), /[\\/]\.env\n$/);
  writeFileSync(probe.log, '');
}

const textsOf = (root, paths) => paths.map((path) => [path, readFileSync(join(root, path), 'latin1')]);

function assertNowhere(where, texts) {
  for (const [name, text] of texts) for (const secret of SECRETS) assert.ok(!text.includes(secret), `${secret.slice(0, 4)}... appears in ${where} ${name}`);
}

test('TC-creator-register-02 neither the project token nor GH_TOKEN leaves the environment except as the Authorization header of the service', async () => {
  const source = releaseSource('v2');
  const { repo } = projectWithDotEnv();
  const probe = readsProbe();
  probeCatchesARead(repo, probe);
  service = await fakeService({ token: API_TOKEN, project: 'book-club', githubProject: 7 });
  const fake = setupEnvironment({}, { BOOKCLUB_AUTOPILOT_URL: service.url, BOOKCLUB_AUTOPILOT_TOKEN: API_TOKEN, GH_TOKEN, ...probe.env });

  const setup = await runSetup(repo, fake.env, ['--from', source.url]);
  const registered = await runRegister(repo, fake.env);

  assert.equal(setup.status, 0, setup.stderr);
  assert.equal(registered.status, 0, registered.stderr);
  assert.ok(lines(registered.stdout).includes('registered: book-club'), registered.stdout);
  assertNowhere('the output', [['setup stdout', setup.stdout], ['setup stderr', setup.stderr], ['register stdout', registered.stdout], ['register stderr', registered.stderr]]);
  const calls = ghCalls(fake.log);
  assertNowhere('the gh call', calls.map((call, at) => [String(at), call]));
  assert.deepEqual(calls.filter((call) => SHOWS_TOKEN.test(call)), []);
  assertNowhere('the project file', textsOf(repo, filesUnder(repo, ['.git', '.env'])));
  const common = join(commonDir(repo), 'autopilot');
  assertNowhere('the autopilot file', textsOf(common, filesUnder(common)));
  assertNowhere('the history', [['of every branch', git(['log', '-p', '--all'], repo)]]);
  const model = fake.model();
  assert.equal(model.pulls.length, 1);
  assertNowhere('the body of', [...model.pulls.map((pull) => [pull.title, pull.body]), ...model.issues.map((issue) => [issue.title, issue.body])]);
  assert.ok(service.state.requests.includes('GET /health') && service.state.requests.includes('POST /api/roadmap/rows'), service.state.requests.join('\n'));
  assert.deepEqual([...new Set(service.state.authorizations)], [`Bearer ${API_TOKEN}`]);
  assertNowhere('the request', [...service.state.requests.map((request) => [request, request]), ['bodies', JSON.stringify(service.state.added)]]);
  assert.equal(probe.read(), '');
  const said = lines(registered.stdout);
  const handed = said.slice(0, said.indexOf(HEADING));
  for (const name of ['BOOKCLUB_AUTOPILOT_URL', 'BOOKCLUB_AUTOPILOT_TOKEN']) assert.ok(handed.some((line) => line.includes(name)), name);
  assert.deepEqual(handed.filter(looksSecret), []);
  assert.deepEqual(lines(model.pulls[0].body).filter(looksSecret), []);
  assert.ok(model.pulls[0].body.includes('GITHUB_PROJECT=7 \\'), model.pulls[0].body);
});

test('TC-creator-register-02 a first task whose title holds a bot token is refused before any issue is filed, naming firstTasks[1].title and never the value', async () => {
  const { repo } = mergedProject(specWithoutBoard('web-front-end'));
  const copy = join(commonDir(repo), SPEC_COPY);
  const spec = JSON.parse(readFileSync(copy, 'utf8'));
  spec.firstTasks[1].title = `Post the votes with ${BOT_TOKEN} each month`;
  writeFileSync(copy, JSON.stringify(spec));
  const fake = setupEnvironment({}, { BOOKCLUB_AUTOPILOT_URL: '', BOOKCLUB_AUTOPILOT_TOKEN: '' });

  const setup = await runSetup(repo, fake.env);
  const registered = await runRegister(repo, fake.env);

  const line = 'team spec: firstTasks[1].title holds a secret: name its environment variable instead.';
  for (const run of [setup, registered]) {
    assert.equal(run.status, 1);
    assert.equal(run.stdout, '');
    assert.deepEqual(lines(run.stderr), [line]);
    assert.ok(!`${run.stdout}${run.stderr}`.includes(BOT_TOKEN.split(':')[1]));
  }
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.startsWith('issue create')), []);
  assert.deepEqual(fake.model().issues ?? [], []);
});
