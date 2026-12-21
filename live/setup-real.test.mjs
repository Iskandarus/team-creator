// The owner's real run of the setup and the registration, checked once afterwards on the real project; it only reads: gh views and lists, GET requests to the service, and the kit's update at the tag it already has.
// Needs CREATOR_SETUP_LIVE=1; CREATOR_SETUP_TARGET, the project's folder on main after the owner merged creator/setup-kit; the project's service variables (the names of its autopilot.config.json) in the environment or the Windows user environment;
// gh signed in with read access to the repository and its project; CREATOR_SETUP_TRANSCRIPT, the creator's session transcript (a .jsonl file, or a folder of them); and CREATOR_SETUP_HELP_ANSWERED=1 once the new bot answered the owner's /help.
// It proves that the kit is current at the tag the team's record names, the board has the kit's fields, the first issues are open with their labels and placeholder, the service knows the token as the project's on its board, the roadmap lists the first issues in order, the bot polls, and no transcript line has a token shape or holds the project's token or a 12-character slice of it.
//   CREATOR_SETUP_LIVE=1 CREATOR_SETUP_TARGET=<project> CREATOR_SETUP_TRANSCRIPT=<file> CREATOR_SETUP_HELP_ANSWERED=1 node --test live/setup-real.test.mjs

import '../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { useConfig } from '../.kit/kit/scripts/autopilot/config/active.mjs';
import { CONFIG_FILE, validConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE } from '../.kit/kit/scripts/autopilot/kit/project.mjs';
import { agentOptions } from '../.kit/kit/scripts/autopilot/parallel/agent.mjs';
import { TEST_ON_FIELD, hasTesters, testOnOptions } from '../.kit/kit/scripts/autopilot/parallel/fields/test-on.mjs';
import { STATUS } from '../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { connect, settingsFromEnvironment } from '../.kit/kit/scripts/autopilot/service/api.mjs';
import { SPEC_COPY } from '../build/build.mjs';
import { gh, git, gitCommonDir } from '../build/git.mjs';
import { looksSecret } from '../build/spec/refuse/secrets.mjs';
import { validSpec } from '../build/spec/validate.mjs';
import { TEAM_RECORD } from '../edit/record.mjs';
import { KIT_SOURCE } from '../setup/kit-tag.mjs';
import { projectName } from '../setup/register/block.mjs';
import { checkRegistration } from '../setup/register/health.mjs';
import { SETUP_RESULT } from '../setup/state.mjs';

const LIVE = process.env.CREATOR_SETUP_LIVE === '1';
const SKIP = !LIVE && 'needs CREATOR_SETUP_LIVE=1 and the owner\'s real project set up and registered';
const TARGET = process.env.CREATOR_SETUP_TARGET ?? '';
const PLACEHOLDER = 'To be written by the test designer before the work.';
const POLLED_WITHIN_MS = 10 * 60 * 1000;
const SLICE = 12;

let project;

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function mustGhJson(args) {
  const result = gh(args, TARGET);
  assert.ok(result.ok, `gh ${args.slice(0, 2).join(' ')} failed: ${(result.stderr || result.stdout).trim().split('\n').at(-1)}`);
  return JSON.parse(result.stdout);
}

before(() => {
  if (!LIVE) return;
  assert.ok(TARGET, 'CREATOR_SETUP_TARGET names the project folder');
  const common = gitCommonDir(TARGET);
  const config = validConfig(readJson(join(TARGET, CONFIG_FILE)));
  useConfig(config);
  const spec = validSpec(readJson(join(common, SPEC_COPY)));
  project = { config, spec, record: readJson(join(common, SETUP_RESULT)), team: readJson(join(TARGET, TEAM_RECORD)), lock: readJson(join(TARGET, LOCK_FILE)), settings: settingsFromEnvironment(), clean: git(['status', '--porcelain'], TARGET) };
});

after(() => {
  if (!LIVE) return;
  assert.equal(git(['status', '--porcelain'], TARGET), project.clean, 'the live test changed the project');
  useConfig(null);
});

test("TC-creator-register-03 the kit is at the tag the team's record names and current", { skip: SKIP }, () => {
  assert.equal(project.lock.source, KIT_SOURCE);
  assert.equal(project.lock.tag, project.team.kit.tag);
  assert.equal(project.lock.commit, project.team.kit.commit);
  const update = spawnSync(process.execPath, [join(TARGET, 'scripts/autopilot/kit/kit.mjs'), 'update', '--ref', project.lock.tag], { cwd: TARGET, encoding: 'utf8' });
  assert.equal(update.status, 0, update.stderr);
  assert.equal(update.stdout.trim(), `already at ${project.lock.tag}`);
});

test('TC-creator-register-03 the board has the ten statuses, Agent and, with testers, Test on', { skip: SKIP }, () => {
  const { number, owner } = project.config.project;
  const { fields } = mustGhJson(['project', 'field-list', String(number), '--owner', owner, '--format', 'json']);
  const options = (name) => fields.find((field) => field.name === name)?.options?.map((option) => option.name);
  assert.equal(number, project.record.board.number);
  assert.deepEqual(options('Status'), Object.values(STATUS));
  assert.deepEqual(options('Agent'), agentOptions());
  assert.deepEqual(options(TEST_ON_FIELD), hasTesters() ? testOnOptions() : undefined);
});

test('TC-creator-register-03 the first issues are open with their type label and the test cases placeholder', { skip: SKIP }, () => {
  const tasks = project.spec.firstTasks;
  assert.deepEqual(project.record.issues.map(({ title }) => title), tasks.map(({ title }) => title));
  for (const [index, issue] of project.record.issues.entries()) {
    const viewed = mustGhJson(['issue', 'view', String(issue.number), '--repo', project.config.repository, '--json', 'state,title,labels,body']);
    assert.equal(viewed.state, 'OPEN', `issue ${issue.number}`);
    assert.equal(viewed.title, tasks[index].title);
    assert.deepEqual(viewed.labels.map(({ name }) => name), [tasks[index].type]);
    assert.ok(viewed.body.includes(PLACEHOLDER), `issue ${issue.number} has no placeholder`);
  }
});

test('TC-creator-register-03 the service knows the token as the project on its board', { skip: SKIP }, async () => {
  const name = projectName(project.spec);
  const { code, lines } = await checkRegistration({ name, board: project.config.project.number, settings: project.settings });

  assert.deepEqual(lines, [`registered: ${name}`]);
  assert.equal(code, 0);
});

test('TC-creator-register-03 the roadmap lists the first issues in order', { skip: SKIP }, async () => {
  const numbers = project.record.issues.map(({ number }) => number);
  const rows = await connect(project.settings).roadmap();

  assert.deepEqual(rows.map(({ issue }) => issue).filter((issue) => numbers.includes(issue)), numbers);
});

test('TC-creator-register-03 the bot polls and answered the owner\'s /help', { skip: SKIP }, async () => {
  const health = await connect(project.settings).health();

  assert.ok(Date.now() - Date.parse(health.bot_polled_at ?? '') < POLLED_WITHIN_MS, `the bot last polled at ${health.bot_polled_at ?? 'never'}`);
  assert.equal(process.env.CREATOR_SETUP_HELP_ANSWERED, '1', 'send the new bot /help and set CREATOR_SETUP_HELP_ANSWERED=1 once it answered');
});

const slices = (secret) => (secret.length <= SLICE ? [secret] : Array.from({ length: secret.length - SLICE + 1 }, (_, at) => secret.slice(at, at + SLICE)));

function transcripts(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path).filter((name) => name.endsWith('.jsonl')).map((name) => join(path, name));
}

test('TC-creator-register-03 no line of the creator\'s session transcript has a token shape or holds the project\'s token', { skip: SKIP }, () => {
  const source = process.env.CREATOR_SETUP_TRANSCRIPT ?? '';
  assert.ok(source, 'CREATOR_SETUP_TRANSCRIPT names the transcript');
  const files = transcripts(source);
  assert.ok(files.length > 0, `no .jsonl in ${source}`);
  assert.ok(project.settings.token, `${project.config.service.tokenVariable} is not set`);
  const parts = slices(project.settings.token);
  const lines = files.flatMap((file) => readFileSync(file, 'utf8').split('\n').map((line, at) => ({ place: `${file}:${at + 1}`, line })));
  const where = (holds) => lines.filter(({ line }) => holds(line)).map(({ place }) => place);

  assert.deepEqual(where(looksSecret), [], 'these lines have a token shape');
  assert.deepEqual(where((line) => parts.some((part) => line.includes(part))), [], "these lines hold the project's token or a slice of it");
});
