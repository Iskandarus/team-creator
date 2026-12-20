import { IGNORE_FILE, STATE_LINE, commitIgnores, ownersProject, ownersSetup } from './support.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { git, projectWithOrigin, removeTempFolders, runBuild, specOf } from '../../support.mjs';
import { FORM_LINE, formLineOf, proposeWithPulls } from '../../form-check/support.mjs';
import { PINNED_TAG } from '../kit-check/support.mjs';
import { statusOf } from '../kit-check/named-kit.mjs';
import { BRANCH, LOCK, assertNothingWritten, onBranch } from '../named-kit/support.mjs';
import { lines, releaseSource, runNode, runSetup, statusesOnBoard } from '../support.mjs';

after(removeTempFolders);

const KIT_RULE = '.claude/rules/autopilot-kit.md';
const LOADS = "const { loadConfig } = await import(process.argv[1]); console.log(loadConfig(process.cwd()).project.number);";
const KIT_COMMIT = `Install the autopilot kit at ${PINNED_TAG} with its lock`;

let source;
before(() => {
  source = releaseSource(PINNED_TAG);
});

const subjectsOf = (repo) => git(['log', '--reverse', '--format=%s', `main..${BRANCH}`], repo).split('\n');

test('TC-kit-pin-v14-02 a team on the default kit passes the form check and is set up at the pinned tag with its first tasks on the board', async () => {
  const { repo } = ownersProject(source);
  const fake = ownersSetup(source);

  const result = await runSetup(repo, fake.env);

  assert.equal(result.status, 0, result.stderr);
  const lock = JSON.parse(onBranch(repo, LOCK));
  assert.equal(lock.tag, PINNED_TAG);
  assert.ok(KIT_RULE in lock.files);
  assert.ok(onBranch(repo, KIT_RULE).length > 0);
  assert.deepEqual(statusesOnBoard(fake.model()), [[1, 'Todo'], [2, 'Todo'], [3, 'Todo']]);
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['status', '--porcelain'], repo), '');
  assert.deepEqual(fake.left(), []);

  git(['switch', '-q', BRANCH], repo);
  const loaded = runNode(['--input-type=module', '-e', LOADS, pathToFileURL(join(repo, 'scripts/autopilot/config/load.mjs')).href], repo);
  assert.deepEqual([loaded.status, loaded.stdout.trim()], [0, '7'], loaded.stderr);
});

test("TC-kit-pin-v14-02 the pull request of that team names the form check's answer as clean", () => {
  const { repo } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const { run, result, pulls } = proposeWithPulls(repo);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(result.form, 'clean');
  assert.equal(formLineOf(pulls()[0].body), `${FORM_LINE}clean.`);
});

const OWN_IGNORES = 'dist/\n*.log\n';
const WITHOUT_THE_LINE = [
  ['(a) a .gitignore without the line', OWN_IGNORES],
  ['(b) no .gitignore', null],
];

/** Makes a hook of `repo` that refuses the kit commit and no other. */
function refuseKitCommit(repo) {
  const hook = join(repo, '.git', 'hooks', 'commit-msg');
  mkdirSync(join(repo, '.git', 'hooks'), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\nif grep -q "^Install the autopilot kit" "$1"; then exit 1; fi\n');
  chmodSync(hook, 0o755);
}

for (const [name, ignores] of WITHOUT_THE_LINE) {
  test(`TC-kit-pin-v14-03 the line of the state folder the install adds is in the kit commit: ${name}`, async () => {
    const { repo } = ownersProject(source);
    commitIgnores(repo, ignores);
    const fake = ownersSetup(source);

    const first = await runSetup(repo, fake.env);

    assert.equal(first.status, 0, first.stderr);
    assert.equal(subjectsOf(repo).at(-1), KIT_COMMIT);
    assert.ok(git(['diff', '--name-only', `${BRANCH}~1`, BRANCH], repo).split('\n').includes(IGNORE_FILE));
    const held = onBranch(repo, IGNORE_FILE).split('\n');
    assert.ok(held.includes(STATE_LINE), held.join('\n'));
    assert.deepEqual(held.slice(0, 2), ignores === null ? held.slice(0, 2) : ['dist/', '*.log']);
    assert.equal(git(['status', '--porcelain'], repo), '');
    assert.equal(existsSync(join(repo, IGNORE_FILE)), ignores !== null);

    const second = await runSetup(repo, fake.env);

    assert.equal(second.status, 0, second.stderr);
  });

  test(`TC-kit-pin-v14-03 a kit commit that fails leaves .gitignore as it was: ${name}`, async () => {
    const { repo } = ownersProject(source);
    const main = commitIgnores(repo, ignores);
    refuseKitCommit(repo);

    const result = await runSetup(repo, ownersSetup(source).env);

    assert.equal(result.status, 1, result.stdout);
    assert.match(lines(result.stderr).at(-1), /^The setup stopped: git commit failed/);
    assert.equal(existsSync(join(repo, IGNORE_FILE)) ? readFileSync(join(repo, IGNORE_FILE), 'utf8') : null, ignores);
    assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
    assert.equal(git(['rev-parse', 'main'], repo), main);
    assert.equal(statusOf(repo), '');
  });
}

test('a .gitignore the project keeps out of git gets the line of the state folder on disk and stays out of the kit commit', async () => {
  const { repo } = ownersProject(source);
  commitIgnores(repo, null);
  mkdirSync(join(repo, '.git', 'info'), { recursive: true });
  writeFileSync(join(repo, '.git', 'info', 'exclude'), `${IGNORE_FILE}\n`);
  writeFileSync(join(repo, IGNORE_FILE), OWN_IGNORES);

  const result = await runSetup(repo, ownersSetup(source).env);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(['ls-tree', '--name-only', BRANCH, '--', IGNORE_FILE], repo), '');
  assert.ok(readFileSync(join(repo, IGNORE_FILE), 'utf8').startsWith(OWN_IGNORES));
  assert.equal(statusOf(repo), '');
});

test('a .gitignore this clone marks as unchanged stops the setup before any write when the install would add the line to it', async () => {
  const project = ownersProject(source);
  const main = commitIgnores(project.repo, OWN_IGNORES);
  git(['update-index', '--skip-worktree', IGNORE_FILE], project.repo);
  const fake = ownersSetup(source);

  const result = await runSetup(project.repo, fake.env);

  assert.equal(result.status, 1, result.stdout);
  assert.ok(lines(result.stderr).at(-1).startsWith(`the setup writes ${IGNORE_FILE}, which this clone marks`), result.stderr);
  assert.equal(readFileSync(join(project.repo, IGNORE_FILE), 'utf8'), OWN_IGNORES);
  assertNothingWritten({ ...project, main }, fake);
});
