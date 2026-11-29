import { emptyRepo, removeTempFolders, runBuild, specOf, tempFolder } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { lines, runRegister } from './setup/support.mjs';
import { kitSnapshot, noServiceGit } from './setup/register/scripts.mjs';
import { proposalBody } from '../build/render/body.mjs';

const build = { kept: [] };
const NOT_REGISTERED = "The project is not registered in the autopilot service: the owner wants the questions of the team in the chat, and nothing reaches a bot. The service can be set up later with the same variables.";

after(removeTempFolders);
const SECRET = /ghp_|github_pat_|\d{5,}:[A-Za-z0-9_-]{5,}|\b[0-9a-f]{64}\b/;

function csvtidy(overrides = {}) {
  const spec = specOf('go-cli');
  spec.service.tokenVariable = 'CSVTIDY_AUTOPILOT_API_TOKEN';
  spec.project.board.number = 1;
  return { ...spec, ...overrides };
}

test('TC-add-project-block-04 renders the filled block into the pull request body for a bot channel', () => {
  const body = proposalBody({ spec: csvtidy(), build, form: 'clean' });

  assert.match(body, /### Registering the project in the autopilot service/);
  for (const line of ['NAME=csvtidy', 'REPO=example/csvtidy', 'GITHUB_PROJECT=1', 'CLIENT_URL_VARIABLE=CSVTIDY_AUTOPILOT_URL', 'CLIENT_TOKEN_VARIABLE=CSVTIDY_AUTOPILOT_API_TOKEN']) {
    assert.ok(body.split('\n').includes(`${line} \\`), line);
  }
  assert.ok(body.includes('bash ../scripts/add-project/register.sh'));
  assert.ok(body.includes('python -m autopilot_service cloud-logout --project csvtidy'));
  assert.doesNotMatch(body, SECRET);
});

test('TC-add-project-block-04 renders no block and says the project is not registered for a chat channel', () => {
  const spec = csvtidy();
  spec.owner = { ...spec.owner, channel: 'chat' };

  const body = proposalBody({ spec, build, form: 'clean' });

  assert.match(body, /The project is not registered in the autopilot service/);
  assert.doesNotMatch(body, /register\.sh|NAME=csvtidy/);
});

test('TC-add-project-block-04 derives a valid name from a project name with capitals and spaces', () => {
  const spec = csvtidy();
  spec.project = { ...spec.project, name: 'TG Resource Manager' };

  assert.ok(proposalBody({ spec, build, form: 'clean' }).includes('NAME=tg-resource-manager \\'));
});

test('TC-add-project-block-04 falls back to the repository name when the project name has no Latin letter or digit', () => {
  const spec = csvtidy();
  spec.project = { ...spec.project, name: '!!!' };

  const body = proposalBody({ spec, build, form: 'clean' });

  assert.ok(body.split('\n').includes('NAME=csvtidy \\'));
});

test('the block of the team pull request is a preview: the registration step hands the one to paste with the board number', () => {
  const spec = csvtidy();
  delete spec.project.board.number;

  const said = proposalBody({ spec, build, form: 'clean' }).split('\n');

  const preview = said.findIndex((line) => line.startsWith('Not to paste yet: '));
  assert.ok(preview !== -1 && preview < said.indexOf('NAME=csvtidy \\'), said.join('\n'));
  assert.ok(said.includes('GITHUB_PROJECT= \\'));
  assert.ok(said.some((line) => line.startsWith('`GITHUB_PROJECT` is empty until the board exists: ') && line.includes("hands this block again with the board's number")));
});

const registrationSection = (body) => {
  const said = body.split('\n');
  const start = said.indexOf('### Registering the project in the autopilot service') + 1;
  const end = said.findIndex((line, at) => at >= start && line.startsWith('#'));
  return said.slice(start, end).filter(Boolean);
};

test('TC-no-service-access-05 the chat channel renders the not-registered line and its registration step says only that, with the service repository out of reach and no scripts fetched', async () => {
  const spec = specOf('python-pipeline');
  const repo = emptyRepo();
  const built = runBuild(spec, repo);
  assert.equal(built.status, 0, built.stderr);
  const kit = kitSnapshot();
  const into = tempFolder('add-project-');

  const body = proposalBody({ spec, build, form: 'clean' });
  const result = await runRegister(repo, { ...process.env, ...noServiceGit() });

  assert.deepEqual(registrationSection(body), [NOT_REGISTERED]);
  assert.deepEqual(lines(result.stdout), [NOT_REGISTERED]);
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
  assert.deepEqual(kitSnapshot(), kit);
  assert.equal(existsSync(join(into, 'scripts', 'add-project')), false);
});
