import { STATUSES, VIEW_LINE, boardStep, ghCalls, ownBoard, removeTempFolders, restoreEnvironment, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { SetupError } from '../../../setup/state.mjs';

afterEach(restoreEnvironment);
after(removeTempFolders);

function namingBoard(number) {
  const spec = specOf('go-cli');
  spec.project.board.number = number;
  return spec;
}

const card = (number, option) => ({ id: `PVTI_${number}`, url: `https://github.com/example/csvtidy/issues/${number}`, number, values: { STATUS_9: option } });

function statusNames(model) {
  const board = model.projects[9];
  const status = board.fields.find((field) => field.name === 'Status');
  return board.items.map((item) => [item.number, status.options.find((option) => option.id === item.values[status.id])?.name]);
}

const BOARD_VIEW = { layout: 'BOARD_LAYOUT', verticalGroupByFields: { nodes: [{ name: 'Status' }] } };

test('TC-creator-setup-named-board-01 takes the linked board the spec names and creates or links nothing', () => {
  const { run, said, fake, record } = boardStep(namingBoard(9), { projects: { 9: ownBoard() } });

  const { board } = run();

  assert.deepEqual(board, { number: 9, id: 'PVT_9', url: 'https://github.com/users/example/projects/9', linked: true, existing: true });
  assert.deepEqual(record.state.board, board);
  const calls = ghCalls(fake.log);
  assert.ok(!calls.some((call) => call.startsWith('project create') || call.startsWith('project link')), calls.join('\n'));
  assert.ok(said.includes('Took the board autopilot.config.json names: project 9 of example, "The old board".'), said.join('\n'));
});

test('TC-creator-setup-named-board-02 links the board the spec names once when it is not linked yet', () => {
  const { run, fake, record } = boardStep(namingBoard(9), { projects: { 9: ownBoard({ linked: false }) } });

  run();

  const calls = ghCalls(fake.log);
  assert.deepEqual(calls.filter((call) => call.startsWith('project link')), ['project link 9 --owner example --repo example/csvtidy']);
  assert.ok(!calls.some((call) => call.startsWith('project create')), calls.join('\n'));
  assert.equal(record.state.board.linked, true);
  assert.deepEqual(fake.model().projects[9].links, ['example/csvtidy']);
});

test('TC-creator-setup-named-board-03 a number that names no board of the owner stops the step in one line before anything is written', () => {
  const { run, fake, recordWritten } = boardStep(namingBoard(42), { projects: { 9: ownBoard() } });

  assert.throws(run, (error) => error instanceof SetupError && /board 42 of example/.test(error.message) && !error.message.includes('\n'));

  assert.equal(recordWritten(), false);
  assert.deepEqual(ghCalls(fake.log), ['project view 42 --owner example --format json']);
});

test('TC-creator-setup-named-board-05 the owner is not asked to add a Board view the board already has', () => {
  const withView = boardStep(namingBoard(9), { projects: { 9: ownBoard({ views: [BOARD_VIEW] }) } });
  const { guide } = withView.run();
  assert.ok(!guide.some((line) => VIEW_LINE.test(line)), guide.join('\n'));
  assert.ok(!withView.said.some((line) => VIEW_LINE.test(line)), withView.said.join('\n'));

  const otherViews = [{ layout: 'TABLE_LAYOUT', verticalGroupByFields: { nodes: [] } }, { layout: 'BOARD_LAYOUT', verticalGroupByFields: { nodes: [{ name: 'Agent' }] } }];
  const withoutView = boardStep(namingBoard(9), { projects: { 9: ownBoard({ views: otherViews }) } });
  assert.ok(withoutView.run().guide.some((line) => VIEW_LINE.test(line)));
});

test('TC-creator-setup-named-board-06 a board with cards keeps every card in its status and names the old options it left', () => {
  const items = [card(1, 'OPT_Todo'), card(2, 'OPT_In_Progress'), card(3, 'OPT_Done')];
  const { run, said, fake, fields } = boardStep(namingBoard(9), { projects: { 9: ownBoard({ items }) } });

  run();

  assert.deepEqual(statusNames(fake.model()), [[1, 'Todo'], [2, 'In Progress'], [3, 'Done']]);
  assert.deepEqual([...fields(9).Status].sort(), [...STATUSES, 'In Progress'].sort());
  assert.ok(said.includes("The board has cards, so its own Status options In Progress stay beside the kit's ten."), said.join('\n'));
});
