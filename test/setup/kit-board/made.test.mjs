import { BOARD_TITLE, KIT_FILE, SET_WORDS, boardSpec, callsStarting, fieldsOf, subjectsOn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setValues } from '../../../build/render/kit/config/values.mjs';
import { mergedTeam } from '../../build/described-kit/support.mjs';
import { runRead } from '../../edit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { ownBoard } from '../board/support.mjs';
import { bytesAt, sha256 } from '../copied-kit/support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { BRANCH, namedSetup, onBranch } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup, setupRecord, writeModel } from '../support.mjs';

after(removeTempFolders);

const TEAM_RECORD = '.claude/autopilot-team.lock.json';
const CREATE = 'project create --owner example --title csvtidy --format json';
const LINK = 'project link 7 --owner example --repo example/csvtidy';

test('TC-kit-board-setup-01 a kit that keeps its board number in its own configuration gets a board with its words and that number committed there', async () => {
  const kit = loopKit();
  const project = mergedTeam(boardSpec(kit));
  const { repo } = project;
  const mainText = String(bytesAt(repo, 'main', KIT_FILE));
  assert.equal(mainText.includes('[board]'), false, mainText);
  const fake = namedSetup();

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const calls = ghCalls(fake.log);
  assert.deepEqual(callsStarting(calls, 'project create'), [CREATE]);
  assert.deepEqual(callsStarting(calls, 'project link'), [LINK]);
  assert.ok(lines(run.stdout).includes(SET_WORDS), run.stdout);
  assert.deepEqual(fieldsOf(fake.model(), 7), [['Status', ['Todo', 'Doing', 'Done']]]);
  assert.deepEqual(subjectsOn(repo), ['Point the kit at the board, project 7', `Install the kit at ${kit.commit.slice(0, 12)} with its lock`]);
  const pointed = git(['diff', '--name-only', `main..${BRANCH}~1`], repo).split('\n').sort();
  assert.deepEqual(pointed, [TEAM_RECORD, KIT_FILE]);
  const text = String(bytesAt(repo, `${BRANCH}~1`, KIT_FILE));
  assert.equal(text, setValues(mainText, 'toml', [{ key: 'board.number', value: 7 }], KIT_FILE));
  assert.equal(text, `${mainText}\n[board]\nnumber = 7\n`);
  assert.equal(JSON.parse(onBranch(repo, TEAM_RECORD)).files[KIT_FILE], sha256(text));
  const pull = fake.model().pulls[0];
  assert.equal(pull.title, BOARD_TITLE);
  assert.ok(pull.body.includes(`\`${KIT_FILE}\``) && pull.body.includes('project 7'), pull.body);
  assert.equal(setupRecord(repo).board.number, 7);

  const calls2 = ghCalls(fake.log).length;
  const again = await runSetup(repo, fake.env);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(callsStarting(ghCalls(fake.log).slice(calls2), 'project create'), []);

  git(['merge', '-q', '--ff-only', BRANCH], repo);
  const read = runRead(repo);
  assert.equal(read.status, 0, read.stderr);
  assert.ok(JSON.parse(read.stdout).unchanged.includes(KIT_FILE), read.stdout);
});

test('TC-kit-board-setup-06 the board the kit configuration names on main is taken, linked already, and given the words of the kit', async () => {
  const kit = loopKit();
  const spec = boardSpec(kit);
  const project = mergedTeam({ ...spec, project: { ...spec.project, board: { ...spec.project.board, number: 9 } } });
  const { repo } = project;
  assert.match(String(bytesAt(repo, 'main', KIT_FILE)), /^\[board\]\nnumber = 9$/m);
  const fake = namedSetup();
  writeModel(fake, { projects: { 9: ownBoard() } });

  const run = await runSetup(repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  const calls = ghCalls(fake.log);
  assert.deepEqual(callsStarting(calls, 'project create', 'project link'), []);
  assert.deepEqual(callsStarting(calls, 'project view'), ['project view 9 --owner example --format json']);
  const said = lines(run.stdout);
  assert.ok(said.includes(`Took the board ${KIT_FILE} names: project 9 of example, "The old board".`), run.stdout);
  assert.ok(said.includes('Set the Status options of the board to Todo, Doing, Done, in place of Todo, In Progress, Done.'), run.stdout);
  assert.deepEqual(fieldsOf(fake.model(), 9), [['Status', ['Todo', 'Doing', 'Done']]]);
  assert.equal(git(['rev-list', '--count', `main..${BRANCH}`], repo), '1');
  assert.deepEqual(subjectsOn(repo), [`Install the kit at ${kit.commit.slice(0, 12)} with its lock`]);
  const pull = fake.model().pulls[0];
  assert.equal(pull.title, BOARD_TITLE);
  assert.ok(pull.body.includes(`The board of the team, project 9, was the project's already and is linked to this repository; \`${KIT_FILE}\` holds its number, so the kit finds it.`), pull.body);
  const { board } = setupRecord(repo);
  assert.deepEqual([board.number, board.existing], [9, true]);

  const calls2 = ghCalls(fake.log).length;
  const again = await runSetup(repo, fake.env);
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(callsStarting(ghCalls(fake.log).slice(calls2), 'project create', 'project view', 'project link'), []);
});
