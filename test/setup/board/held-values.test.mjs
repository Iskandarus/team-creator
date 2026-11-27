import { STATUSES, boardStep, ownBoard, removeTempFolders, restoreEnvironment, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { useConfig } from '../../../.kit/kit/scripts/autopilot/config/active.mjs';
import { validConfig } from '../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { agentOptions } from '../../../.kit/kit/scripts/autopilot/parallel/agent.mjs';
import { heldFile } from '../../../.kit/kit/scripts/autopilot/parallel/fields/held-values.mjs';
import { configOf, withBoard } from '../../../build/render/config.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';
import { SetupError } from '../../../setup/state.mjs';
import { writeModel } from '../support.mjs';

afterEach(restoreEnvironment);
after(removeTempFolders);

const BOARD = 9;
const GITHUB_STATUSES = ['Todo', 'In Progress', 'Done'];

function namingBoard() {
  const spec = specOf('go-cli');
  spec.project.board.number = BOARD;
  return spec;
}

const optionId = (name) => `OPT_${name.replace(/ /g, '_')}`;
const card = (number, values) => ({ id: `PVTI_${number}`, url: `https://github.com/example/csvtidy/issues/${number}`, number, values });
const inStatus = (number, name) => card(number, { [`STATUS_${BOARD}`]: optionId(name) });

function valuesOf(model, fieldName) {
  const board = model.projects[BOARD];
  const field = board.fields.find((candidate) => candidate.name === fieldName);
  return board.items.map((item) => [item.number, field.options.find((option) => option.id === item.values[field.id])?.name]);
}

const optionsOf = (model, fieldName) => model.projects[BOARD].fields.find((field) => field.name === fieldName).options;
const heldIn = (root, field) => JSON.parse(readFileSync(heldFile(root, field), 'utf8'));
const REFUSED_WRITES = 'GraphQL: the stand-in refuses card value writes now';
const notFinished = (root, field, count) => `The ${field} field is not finished: ${count} values wait in ${heldFile(root, field)}, since ${REFUSED_WRITES}.`;

function stopOf(run) {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof SetupError, error.stack);
    return error.message;
  }
  assert.fail('the board step did not stop');
}

const setWrites = (fake, valueWritesLeft) => writeModel(fake, { ...fake.model(), valueWritesLeft });

function agentNames() {
  useConfig(validConfig(withBoard(configOf(validSpec(namingBoard())).raw, BOARD)));
  const names = agentOptions();
  useConfig(null);
  return names;
}

test('TC-creator-setup-held-values-01 a run cut while Status values wait says how many and where, and the next run puts every card back in its status', () => {
  const items = [inStatus(1, 'Todo'), inStatus(2, 'In Progress'), inStatus(3, 'Done')];
  const { run, fake, root } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard({ options: GITHUB_STATUSES, items }) }, valueWritesLeft: 1 });

  const stop = stopOf(run);

  const [, file] = stop.match(new RegExp(`3 values wait in (.+), since ${REFUSED_WRITES}\\.$`)) ?? assert.fail(stop);
  assert.ok(file.replaceAll('\\', '/').endsWith('.autopilot/field-values-Status.json'), file);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { PVTI_1: 'Todo', PVTI_2: 'In Progress', PVTI_3: 'Done' });

  setWrites(fake, undefined);
  run();

  assert.equal(existsSync(file), false);
  assert.deepEqual(valuesOf(fake.model(), 'Status'), [[1, 'Todo'], [2, 'In Progress'], [3, 'Done']]);
  assert.equal(fake.model().rewrites, 1);
});

test("TC-creator-setup-held-values-02 Status values left waiting once the options are the kit's ten are put back, although no option changes", () => {
  const items = [inStatus(1, 'Todo'), inStatus(2, 'Done')];
  const { run, fake, root, fields } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard({ options: ['Todo', 'In progress', 'Done'], items }) }, valueWritesLeft: 1 });
  assert.equal(stopOf(run), notFinished(root, 'Status', 2));
  assert.deepEqual(fields(BOARD).Status, STATUSES);
  const options = optionsOf(fake.model(), 'Status');

  setWrites(fake, undefined);
  run();

  assert.deepEqual(valuesOf(fake.model(), 'Status'), [[1, 'Todo'], [2, 'Done']]);
  assert.equal(existsSync(heldFile(root, 'Status')), false);
  assert.deepEqual(optionsOf(fake.model(), 'Status'), options);
  assert.equal(fake.model().rewrites, 1);
});

test('TC-creator-setup-held-values-02 Agent values left waiting while every Agent option is there are put back, although no option changes', () => {
  const names = agentNames();
  const board = ownBoard({ options: STATUSES, items: [card(1, { [`AGENT_${BOARD}`]: `AGT_${names[0]}` }), card(2, { [`AGENT_${BOARD}`]: `AGT_${names[1]}` })] });
  board.fields.push({ id: `AGENT_${BOARD}`, name: 'Agent', options: names.slice(0, -1).map((name) => ({ id: `AGT_${name}`, name })) });
  const { run, fake, root, fields } = boardStep(namingBoard(), { projects: { [BOARD]: board }, valueWritesLeft: 1 });
  assert.equal(stopOf(run), notFinished(root, 'Agent', 2));
  assert.deepEqual(fields(BOARD).Agent, names);
  const options = optionsOf(fake.model(), 'Agent');

  setWrites(fake, undefined);
  run();

  assert.deepEqual(valuesOf(fake.model(), 'Agent'), [[1, names[0]], [2, names[1]]]);
  assert.equal(existsSync(heldFile(root, 'Agent')), false);
  assert.deepEqual(optionsOf(fake.model(), 'Agent'), options);
  assert.equal(fake.model().rewrites, 1);
});

for (const started of [GITHUB_STATUSES, ['Todo', 'In progress', 'Done']]) {
  test(`TC-creator-setup-held-values-05 runs that cannot write the values keep them in the file and the board in the record, on a board that started with ${started.join(', ')}`, () => {
    const items = [inStatus(1, 'Todo'), inStatus(2, started[1]), inStatus(3, 'Done')];
    const { run, fake, root, record, saved } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard({ options: started, items }) }, valueWritesLeft: 1 });
    assert.equal(stopOf(run), notFinished(root, 'Status', 3));
    const held = { PVTI_1: 'Todo', PVTI_2: started[1], PVTI_3: 'Done' };
    assert.deepEqual(heldIn(root, 'Status'), held);
    const board = { ...record.state.board };
    setWrites(fake, 0);

    for (const attempt of ['first', 'second']) {
      assert.equal(stopOf(run), notFinished(root, 'Status', 3), `the ${attempt} run`);
      assert.deepEqual(heldIn(root, 'Status'), held, `the ${attempt} run`);
      assert.deepEqual(saved().board, board, `the ${attempt} run`);
    }

    setWrites(fake, undefined);
    run();

    assert.equal(existsSync(heldFile(root, 'Status')), false);
    assert.deepEqual(valuesOf(fake.model(), 'Status'), [[1, 'Todo'], [2, started[1]], [3, 'Done']]);
    assert.equal(fake.model().rewrites, 1);
  });
}

for (const [name, options, items] of [
  ["the kit's ten after a cut, its cards empty", STATUSES, [card(1, {}), card(2, {}), card(3, {})]],
  ["GitHub's three, its cards in them", GITHUB_STATUSES, [inStatus(1, 'Todo'), inStatus(2, 'In Progress'), inStatus(3, 'Done')]],
]) {
  test(`TC-creator-setup-held-values-06 a file of Status values that is not JSON stops the step with the kit's line and stays as it was, on a board with ${name}`, () => {
    const { run, fake, root } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard({ options, items }) } });
    const file = heldFile(root, 'Status');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'not json');

    assert.equal(stopOf(run), `${file} does not hold card values; it is the only copy, so repair it by hand.`);

    assert.deepEqual(readFileSync(file), Buffer.from('not json'));
    assert.equal(fake.model().rewrites ?? 0, 0);
    assert.equal(fake.model().valueWrites ?? 0, 0);
  });
}
