import { ghCalls, git, lines, mergedProject, releaseSource, runSetup, setupEnvironment, setupRecord, specOf, statusesOnBoard, writeModel } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { removeTempFolders } from '../support.mjs';
import { ownBoard } from './board/support.mjs';

after(removeTempFolders);

const NO_SERVICE = { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' };
const BRANCH = 'creator/setup-kit';
const HELD = '.autopilot/field-values-Status.json';
const CONFIG = 'autopilot.config.json';
const TRACKED = `git tracks ${HELD}, where the kit keeps card values on disk: stop that with git rm --cached "${HELD}" and a commit, and the next run puts the values back; nothing was changed.`;

let source;

before(() => {
  source = releaseSource('v2');
});

function namingBoard() {
  const spec = specOf('go-cli');
  spec.project.board.number = 7;
  return spec;
}

/** The merged team of board 7 with a committed .gitignore that does not ignore .autopilot/, as in a project built before the build added that line. */
function mergedWithoutStateLine() {
  const project = mergedProject(namingBoard());
  const { repo } = project;
  const kept = readFileSync(join(repo, '.gitignore'), 'utf8').split('\n').filter((line) => line.trim() !== '.autopilot/').join('\n');
  writeFileSync(join(repo, '.gitignore'), kept);
  git(['commit', '-q', '-m', 'Stop ignoring the autopilot state folder', '--', '.gitignore'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return { ...project, main: git(['rev-parse', 'main'], repo) };
}

const card = (number, option) => ({ id: `PVTI_${number}`, url: `https://github.com/example/csvtidy/issues/${number}`, number, values: { STATUS_7: option } });
const kitCommitPaths = (repo) => git(['log', '--name-only', '--format=', `main..${BRANCH}`], repo).split('\n').filter(Boolean);
const statusOf = (repo) => git(['status', '--porcelain', '-z', '--untracked-files=all'], repo).split('\0').filter(Boolean);

function writeIn(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commitIn(repo, path, text) {
  writeIn(repo, path, text);
  git(['add', '-f', '--', path], repo);
  git(['commit', '-q', '-m', 'Keep the card values'], repo);
}

test('TC-creator-setup-held-values-03 the next run of a setup cut while Status values wait passes the clean check, puts them back and leaves them out of the kit commit', async () => {
  const { repo } = mergedWithoutStateLine();
  const items = [card(11, 'OPT_Todo'), card(12, 'OPT_In_Progress'), card(13, 'OPT_Done')];
  const fake = setupEnvironment({ projects: { 7: ownBoard({ number: 7, items }) }, valueWritesLeft: 1 }, NO_SERVICE);
  const cut = await runSetup(repo, fake.env, ['--from', source.url]);
  assert.equal(cut.status, 1, cut.stdout);
  assert.match(cut.stderr, /The Status field is not finished: 3 values wait in /);
  assert.deepEqual(statusOf(repo), [`?? ${HELD}`]);
  writeModel(fake, { ...fake.model(), valueWritesLeft: undefined });

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /Uncommitted changes/);
  assert.equal(existsSync(join(repo, HELD)), false);
  assert.deepEqual(statusesOnBoard(fake.model()).filter(([number]) => number > 10), [[11, 'Todo'], [12, 'In Progress'], [13, 'Done']]);
  const committed = kitCommitPaths(repo);
  assert.ok(committed.includes('autopilot-kit.lock.json'), committed.join('\n'));
  assert.deepEqual(committed.filter((path) => path.includes('.autopilot/')), []);
});

const OTHER_CHANGES = [
  ['an untracked notes.txt', 'notes.txt', (repo) => writeIn(repo, 'notes.txt', 'a note\n')],
  ['an untracked .autopilot/other.json', '.autopilot/other.json', (repo) => writeIn(repo, '.autopilot/other.json', '{}\n')],
  ['an untracked .autopilot/field-values-Other.json', '.autopilot/field-values-Other.json', (repo) => writeIn(repo, '.autopilot/field-values-Other.json', '{"PVTI_1":"Todo"}')],
  ['a changed tracked autopilot.config.json', CONFIG, (repo) => appendFileSync(join(repo, CONFIG), '\n')],
];

let refused;

for (const [name, path, change] of OTHER_CHANGES) {
  test(`TC-creator-setup-held-values-04 the waiting Status values beside ${name} refuse only the other change, before any gh call`, async () => {
    refused ??= mergedWithoutStateLine().repo;
    writeIn(refused, HELD, '{"PVTI_1":"Todo"}');
    const { env, log } = setupEnvironment({}, NO_SERVICE);
    change(refused);
    try {
      const result = await runSetup(refused, env, ['--from', source.url]);

      assert.equal(result.status, 1, result.stdout);
      assert.deepEqual(lines(result.stderr), [`Uncommitted changes: ${path}. Commit or remove them first; nothing was changed.`]);
      assert.doesNotMatch(`${result.stdout}${result.stderr}`, /field-values-Status/);
      assert.deepEqual(ghCalls(log), []);
      assert.equal(setupRecord(refused), null);
    } finally {
      if (path === CONFIG) git(['checkout', '--', CONFIG], refused);
      else rmSync(join(refused, path), { force: true });
    }
  });
}

test('TC-creator-setup-held-values-07 a file of card values that git tracks stops the setup with the line that says how to stop tracking it', async () => {
  const { repo } = mergedWithoutStateLine();
  const bytes = '{"PVTI_11":"Todo"}';
  commitIn(repo, HELD, bytes);
  const { env, log } = setupEnvironment({ projects: { 7: ownBoard({ number: 7, items: [card(11, 'OPT_Done')] }) } }, NO_SERVICE);

  const result = await runSetup(repo, env, ['--from', source.url]);

  assert.equal(result.status, 1, result.stdout);
  assert.deepEqual(lines(result.stderr), [TRACKED]);
  assert.deepEqual(ghCalls(log), []);
  assert.equal(setupRecord(repo), null);
  assert.equal(git(['ls-files', '--', HELD], repo), HELD);
  assert.deepEqual(readFileSync(join(repo, HELD)), Buffer.from(bytes));
  assert.deepEqual(statusOf(repo), []);
});

test('a changed file of Status values that git tracks gets the line that says how to stop tracking it', async () => {
  const { repo } = mergedWithoutStateLine();
  commitIn(repo, HELD, '{"PVTI_1":"Todo"}');
  writeIn(repo, HELD, '{"PVTI_1":"Done"}');
  const { env, log } = setupEnvironment({}, NO_SERVICE);

  const result = await runSetup(repo, env, ['--from', source.url]);

  assert.equal(result.status, 1, result.stdout);
  assert.deepEqual(lines(result.stderr), [TRACKED]);
  assert.deepEqual(ghCalls(log), []);
});

test('once the owner does what that line says, the next run puts the values back and the file goes', async () => {
  const { repo } = mergedWithoutStateLine();
  commitIn(repo, HELD, '{"PVTI_11":"Todo","PVTI_12":"Done"}');
  git(['rm', '-q', '--cached', HELD], repo);
  git(['commit', '-q', '-m', 'Stop tracking the card values'], repo);
  const items = [card(11, null), card(12, null)];
  const fake = setupEnvironment({ projects: { 7: ownBoard({ number: 7, options: ['Todo', 'In progress', 'Done'], items }) } }, NO_SERVICE);

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(repo, HELD)), false);
  assert.deepEqual(statusesOnBoard(fake.model()).filter(([number]) => number > 10), [[11, 'Todo'], [12, 'Done']]);
  assert.deepEqual(statusOf(repo), []);
});

test('TC-creator-setup-held-values-08 the card values of a field the board does not have stay on disk as they were and out of the kit commit', async () => {
  const { repo } = mergedWithoutStateLine();
  const waiting = '.autopilot/field-values-Test on.json';
  writeIn(repo, waiting, '{"PVTI_1":"Desktop"}');
  const fake = setupEnvironment({ projects: { 7: ownBoard({ number: 7 }) } }, NO_SERVICE);

  const result = await runSetup(repo, fake.env, ['--from', source.url]);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(lines(result.stdout).includes(`The board has no Test on field, so the card values in ${waiting} stay there.`), result.stdout);
  assert.deepEqual(readFileSync(join(repo, waiting)), Buffer.from('{"PVTI_1":"Desktop"}'));
  assert.deepEqual(statusOf(repo), [`?? ${waiting}`]);
  assert.deepEqual(kitCommitPaths(repo).filter((path) => path.includes('.autopilot/')), []);
});
