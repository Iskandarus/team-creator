import { boardSpec, callsStarting, fieldsOf, startingTextTeam, subjectsOn } from './support.mjs';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, mergedTeam } from '../../build/described-kit/support.mjs';
import { commonDir, git, removeTempFolders } from '../../support.mjs';
import { ownBoard } from '../board/support.mjs';
import { bytesAt } from '../copied-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, assertNothingWritten, namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup, setupRecord, writeModel } from '../support.mjs';

after(removeTempFolders);

const CREATE = 'project create --owner example --title csvtidy --format json';
const LINK = 'project link 7 --owner example --repo example/csvtidy';
const OPTIONS = ['Todo', 'In Progress', 'Done'];

/** The gh calls of `calls` that name board `number` as the board they act on. */
const callsOnBoard = (calls, number) => calls.filter((call) => new RegExp(`^project [\\w-]+ ${number}( |$)`).test(call));

/** Somebody's board 1: not linked to the project, with the options GitHub starts with and no cards. */
const somebodysBoard = () => ({ ...ownBoard({ number: 1, repository: 'someone/else', options: OPTIONS }), title: "Somebody's board" });

const OWNERS_EDITS = [
  ['a line added elsewhere', 'toml', (text) => text.replace('name = "csvtidy"\n', 'name = "csvtidy"\nmodel = "sonnet"\n')],
  ['a comment on the number\'s line', 'toml', (text) => text.replace('number = 1\n', "number = 1  # the loop's board\n")],
  ['a JSON starting text with a key added', 'json', (text) => text.replace('"name": "csvtidy",\n', '"name": "csvtidy",\n  "model": "sonnet",\n')],
];

/** The team on the kit whose starting text holds board 1 in `format`, merged, with the owner's commit of `edit` on the file after the merge. */
function editedTeam(format, edit) {
  const { kit, path, spec } = startingTextTeam(format);
  const project = mergedTeam(spec);
  const built = String(bytesAt(project.repo, 'main', path));
  const edited = edit(built);
  assert.notEqual(edited, built);
  commitFiles(project.repo, { [path]: edited }, 'Tune the loop');
  return { kit, path, edited, project: { ...project, main: git(['rev-parse', 'main'], project.repo) } };
}

for (const [name, format, edit] of OWNERS_EDITS) {
  test(`TC-board-number-by-value-01 the board number of the kit's starting text is not taken after an owner's edit elsewhere in the file: ${name}`, async () => {
    const { path, edited, project } = editedTeam(format, edit);
    const { repo } = project;
    const fake = namedSetup();
    writeModel(fake, { projects: { 1: somebodysBoard() } });

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    const calls = ghCalls(fake.log);
    assert.deepEqual(callsStarting(calls, 'project create'), [CREATE]);
    assert.deepEqual(callsStarting(calls, 'project link'), [LINK]);
    assert.deepEqual(callsOnBoard(calls, 1), []);
    assert.deepEqual(fieldsOf(fake.model(), 1), [['Status', OPTIONS]]);
    const { board } = setupRecord(repo);
    assert.deepEqual([board.number, board.existing], [7, undefined]);
    assert.equal(subjectsOn(repo)[0], 'Point the kit at the board, project 7');
    const pointed = format === 'json' ? edited.replace('"number": 1', '"number": 7') : edited.replace(/^number = 1\b/m, 'number = 7');
    const firstCommit = git(['rev-list', '--reverse', `main..${BRANCH}`], repo).split('\n')[0];
    assert.equal(String(bytesAt(repo, firstCommit, path)), pointed);
  });
}

const RERUN_KITS = [
  ['the kit whose starting text holds 1', () => startingTextTeam().spec],
  ['the loop kit with no starting text', () => boardSpec(loopKit())],
];

for (const [name, specOf] of RERUN_KITS) {
  test(`TC-board-number-by-value-02 the board number the setup wrote itself is taken on a rerun after the setup record is lost: ${name}`, async () => {
    const { repo } = mergedTeam(specOf());
    const fake = namedSetup();
    const first = await runSetup(repo, fake.env);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(callsStarting(ghCalls(fake.log), 'project create'), [CREATE]);
    git(['merge', '-q', '--ff-only', BRANCH], repo);
    git(['branch', '-q', '-D', BRANCH], repo);
    git(['push', '-q', 'origin', 'main'], repo);
    rmSync(join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json'));
    const before = ghCalls(fake.log).length;

    const run = await runSetup(repo, fake.env);

    assert.equal(run.status, 0, run.stderr);
    const calls = ghCalls(fake.log).slice(before);
    assert.deepEqual(callsStarting(calls, 'project create'), []);
    assert.deepEqual(callsStarting(calls, 'project view'), ['project view 7 --owner example --format json']);
    assert.ok(lines(run.stdout).includes('Took the board loop/config.toml names: project 7 of example, "csvtidy".'), run.stdout);
    const { board } = setupRecord(repo);
    assert.deepEqual([board.number, board.existing], [7, true]);
    assert.deepEqual(Object.keys(fake.model().projects), ['7']);
  });
}

test("TC-board-number-by-value-03 a board number the spec gives is taken even when the kit's starting text holds the same number", async () => {
  const { spec } = startingTextTeam('toml', 1);
  const { repo } = mergedTeam(spec);
  const fake = namedSetup();
  writeModel(fake, { projects: { 1: ownBoard({ number: 1 }) } });

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const calls = ghCalls(fake.log);
  assert.deepEqual(callsStarting(calls, 'project create'), []);
  assert.deepEqual(callsStarting(calls, 'project view'), ['project view 1 --owner example --format json']);
  assert.ok(lines(run.stdout).includes('Took the board loop/config.toml names: project 1 of example, "The old board".'), run.stdout);
  const { board } = setupRecord(repo);
  assert.deepEqual([board.number, board.existing], [1, true]);
});

test("TC-board-number-by-value-04 a kit that cannot be read at its pin when the setup needs its starting text stops the setup before anything is written", async () => {
  const { kit, project } = editedTeam('toml', OWNERS_EDITS[0][2]);
  rmSync(kit.bare, { recursive: true, force: true });
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(lines(run.stderr).at(-1), `the kit at ${kit.commit} of ${kit.url} cannot be read, and nothing was written: the source ${kit.url} does not exist or cannot be read`);
  assertNothingWritten(project, fake);
});
