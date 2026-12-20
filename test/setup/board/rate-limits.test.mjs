import { STATUSES, boardStep, ghCalls, ownBoard, removeTempFolders, restoreEnvironment, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { heldFile } from '../../../.kit/kit/scripts/autopilot/parallel/fields/held-values.mjs';
import { run as kitRun } from '../../../.kit/kit/scripts/autopilot/shell.mjs';
import { waitOutRateLimits } from '../../../setup/github/rate-limits.mjs';
import { SetupError, mustGh } from '../../../setup/state.mjs';

afterEach(restoreEnvironment);
after(removeTempFolders);

const BOARD = 9;
const RATE_LIMIT_TEXTS = ['GraphQL: API rate limit exceeded for user ID 1.', 'HTTP 403: You have exceeded a secondary rate limit. Please wait a few minutes before you try again.', 'unknown owner type', 'HTTP 429: Too Many Requests'];
const SECONDARY = 'HTTP 403: You have exceeded a secondary rate limit.';
const PRIMARY = 'GraphQL: API rate limit exceeded for user ID 1.';
const VALUE_WRITE = 'updateProjectV2ItemFieldValue(';
const FIELD_LIST = `project field-list ${BOARD} --owner example --format json`;
const REFUSED_WRITES = 'GraphQL: the stand-in refuses card value writes now';

function namingBoard() {
  const spec = specOf('go-cli');
  spec.project.board.number = BOARD;
  return spec;
}

const pauseLine = (call, seconds, at) => `gh ${call} hit GitHub's rate limit; trying again in ${seconds} s (pause ${at} of 6).`;
const pausesSaid = (said) => said.filter((line) => line.includes("hit GitHub's rate limit"));
const card = (number, values = {}) => ({ id: `PVTI_${number}`, url: `https://github.com/example/csvtidy/issues/${number}`, number, values });
const inStatus = (number, name) => card(number, { [`STATUS_${BOARD}`]: `OPT_${name.replace(/ /g, '_')}` });

function statusesOf(model) {
  const board = model.projects[BOARD];
  const status = board.fields.find((field) => field.name === 'Status');
  return board.items.map((item) => [item.number, status.options.find((option) => option.id === item.values[status.id])?.name]);
}

function stopOf(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  assert.fail('the board step did not stop');
}

/** Whether the gh call `send` makes is refused, by its answer or by the stop it throws. */
function refusedOf(send) {
  try {
    return send().ok === false;
  } catch (error) {
    return error instanceof SetupError;
  }
}

function assertSentThreeTimesInARow(calls, call) {
  const first = calls.indexOf(call);
  assert.ok(first >= 0, calls.join('\n'));
  assert.deepEqual(calls.slice(first, first + 3), [call, call, call], calls.join('\n'));
  assert.notEqual(calls[first + 3], call, calls.join('\n'));
}

for (const [call, sent, named] of [['repo view', 'repo view example/csvtidy --json projectsV2', 'repo view'], [`project view ${BOARD}`, `project view ${BOARD} --owner example --format json`, 'project view']]) {
  for (const text of RATE_LIMIT_TEXTS) {
    test(`TC-creator-setup-rate-limits-01 the setup's own ${call} refused twice with "${text}" is sent again after 15 and 30 s and the step finishes`, () => {
      const { run, said, slept, fake, saved } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard() }, refusals: [{ call: sent, times: 2, stderr: text }] });

      run();

      assert.equal(saved().board.number, BOARD);
      assertSentThreeTimesInARow(ghCalls(fake.log), sent);
      assert.deepEqual(slept, [15000, 30000]);
      assert.deepEqual(pausesSaid(said), [pauseLine(named, 15, 1), pauseLine(named, 30, 2)]);
    });
  }
}

for (const [call, refusal, named] of [
  ['project field-list', { call: 'project field-list' }, 'project field-list'],
  ['project item-list', { call: 'project item-list' }, 'project item-list'],
  ['the card value write', { call: 'api graphql', query: VALUE_WRITE }, 'api graphql'],
]) {
  test(`TC-creator-setup-rate-limits-02 the kit's ${call} refused twice with a secondary rate limit is sent again and every card keeps its Status`, () => {
    const items = [inStatus(1, 'Todo'), inStatus(2, 'In Progress'), inStatus(3, 'Done')];
    const { run, said, slept, fake, fields, root } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard({ items }) }, refusals: [{ ...refusal, times: 2, stderr: SECONDARY }] });

    run();

    assert.deepEqual([...fields(BOARD).Status].sort(), [...STATUSES, 'In Progress'].sort());
    assert.deepEqual(statusesOf(fake.model()), [[1, 'Todo'], [2, 'In Progress'], [3, 'Done']]);
    assert.equal(existsSync(heldFile(root, 'Status')), false);
    assert.equal(fake.model().rewrites, 1);
    assert.deepEqual(slept, [15000, 30000]);
    assert.deepEqual(pausesSaid(said), [pauseLine(named, 15, 1), pauseLine(named, 30, 2)]);
  });
}

for (const [call, sent, named, own] of [
  ['repo view', 'repo view example/csvtidy --json projectsV2', 'repo view', true],
  ['project field-list', FIELD_LIST, 'project field-list', false],
]) {
  test(`TC-creator-setup-rate-limits-03 a ${call} refused every time is sent 7 times over 495 s and then stops the step with gh's reason`, () => {
    const { run, said, slept, fake, saved } = boardStep(namingBoard(), { projects: { [BOARD]: ownBoard() }, refusals: [{ call: sent, stderr: PRIMARY }] });

    const error = stopOf(run);

    const calls = ghCalls(fake.log);
    assert.equal(calls.filter((logged) => logged === sent).length, 7, calls.join('\n'));
    assert.deepEqual(calls.slice(-7), Array(7).fill(sent));
    assert.deepEqual(slept, [15000, 30000, 60000, 90000, 120000, 180000]);
    assert.equal(slept.reduce((sum, ms) => sum + ms, 0), 495000);
    assert.deepEqual(pausesSaid(said), [15, 30, 60, 90, 120, 180].map((seconds, index) => pauseLine(named, seconds, index + 1)));
    assert.equal(saved().board.number, BOARD);
    if (!own) assert.equal(error.message.split('\n').at(-1), PRIMARY, error.message);
    if (own) assert.ok(error instanceof SetupError && error.message === 'gh repo view failed: GraphQL: API rate limit exceeded for user ID 1.', error.stack);
  });
}

const BURSTS = ['was submitted too quickly', 'You have triggered an abuse detection mechanism'];
const ITEM_LIST = `project item-list ${BOARD}`;

for (const text of BURSTS) {
  const refusing = (rule) => boardStep(namingBoard(), { projects: { [BOARD]: ownBoard() }, refusals: [{ stderr: text, ...rule }] });

  test(`TC-kit-pin-v14-10 a project item-list refused every time with "${text}" is sent 7 times and then stops the step with gh's reason`, () => {
    const { run, said, slept, fake } = refusing({ call: ITEM_LIST });

    const error = stopOf(run);

    const calls = ghCalls(fake.log);
    assert.equal(calls.filter((logged) => logged.startsWith(ITEM_LIST)).length, 7, calls.join('\n'));
    assert.deepEqual(slept, [15000, 30000, 60000, 90000, 120000, 180000]);
    assert.equal(pausesSaid(said).length, 6);
    assert.equal(error.message.split('\n').at(-1), text, error.message);
  });

  test(`TC-kit-pin-v14-10 a project item-list refused twice with "${text}" is answered after 15 and 30 s and the step finishes`, () => {
    const { run, slept, fake, saved } = refusing({ call: ITEM_LIST, times: 2 });

    run();

    assert.equal(saved().board.number, BOARD);
    assert.deepEqual(slept, [15000, 30000]);
    assertSentThreeTimesInARow(ghCalls(fake.log), ghCalls(fake.log).find((logged) => logged.startsWith(ITEM_LIST)));
  });

  for (const [whose, args, send] of [
    ["the setup's", ['issue', 'create', '--title', 'One'], (words, root) => mustGh(words, root)],
    ["the kit's", ['issue', 'create', '--title', 'One'], (words, cwd) => kitRun('gh', words, { cwd })],
    ["the kit's", ['project', 'item-list', String(BOARD)], (words, cwd) => kitRun('gh', words, { cwd, once: true })],
  ]) {
    test(`${whose} ${args.slice(0, 2).join(' ')} that is not to be sent twice is sent once when it is refused with "${text}"`, () => {
      const { fake, root } = refusing({ call: args.slice(0, 2).join(' ') });
      const slept = [];
      const restore = waitOutRateLimits({ say: () => {}, sleep: (ms) => slept.push(ms) });
      try {
        assert.equal(refusedOf(() => send(args, root)), true);
      } finally {
        restore();
      }
      assert.deepEqual([ghCalls(fake.log).length, slept], [1, []]);
    });
  }
}

for (const [call, refusal, stop, board] of [
  [`project view ${BOARD}`, { call: `project view ${BOARD}`, stderr: `GraphQL: Could not resolve to a ProjectV2 with the number ${BOARD}. (user.projectV2)` }, `autopilot.config.json names board ${BOARD} of example, and gh cannot read it: GraphQL: Could not resolve to a ProjectV2 with the number ${BOARD}. (user.projectV2) Nothing was written.`],
  ['project field-list', { call: 'project field-list', stderr: 'error: your authentication token is missing required scopes [read:project]' }, `gh ${FIELD_LIST} failed:\nerror: your authentication token is missing required scopes [read:project]`],
  ['project field-list', { call: 'project field-list', stderr: 'HTTP 403: Resource not accessible by integration' }, `gh ${FIELD_LIST} failed:\nHTTP 403: Resource not accessible by integration`],
  ['the card value write', null, REFUSED_WRITES, ownBoard({ items: [inStatus(1, 'Todo')] })],
]) {
  test(`TC-creator-setup-rate-limits-04 ${call} refused with "${refusal?.stderr ?? REFUSED_WRITES}" stops the step at once with no pause`, () => {
    const model = refusal ? { projects: { [BOARD]: ownBoard() }, refusals: [{ ...refusal, times: 1 }] } : { projects: { [BOARD]: board }, valueWritesLeft: 0 };
    const { run, said, slept, fake } = boardStep(namingBoard(), model);

    const error = stopOf(run);

    assert.equal(error.message, stop);
    const calls = ghCalls(fake.log);
    if (refusal) assert.equal(calls.filter((logged) => logged.startsWith(refusal.call)).length, 1, calls.join('\n'));
    else assert.equal(fake.model().valueWrites, 1);
    assert.deepEqual(slept, []);
    assert.deepEqual(pausesSaid(said), []);
  });
}

const HELD = { PVTI_1: 'Todo', PVTI_2: 'In Progress', PVTI_3: 'Done' };
const GONE = { PVTI_1: 'Review', PVTI_2: 'Review', PVTI_3: 'Review' };
const emptyCards = () => [card(1), card(2), card(3)];

for (const [name, model, held, reason] of [
  ['every card value write refused', { projects: { [BOARD]: ownBoard({ items: emptyCards() }) }, valueWritesLeft: 0 }, HELD, REFUSED_WRITES],
  ['a board with no cards', { projects: { [BOARD]: ownBoard() } }, HELD, 'the read shows no cards on the board, which cannot be told from a broken read'],
  ['a held name no option of the field has', { projects: { [BOARD]: ownBoard({ items: emptyCards() }) } }, GONE, 'an option these values name is gone from the field'],
  ['a refusal whose reason ends with a period', { projects: { [BOARD]: ownBoard({ items: emptyCards() }) }, refusals: [{ call: 'api graphql', query: VALUE_WRITE, stderr: `${REFUSED_WRITES}.` }] }, HELD, REFUSED_WRITES],
]) {
  test(`TC-creator-setup-rate-limits-06 held Status values the step cannot put back stop it with the kit's reason, on ${name}`, () => {
    const { run, root } = boardStep(namingBoard(), model);
    const file = heldFile(root, 'Status');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(held));

    const error = stopOf(run);

    assert.ok(error instanceof SetupError, error.stack);
    assert.equal(error.message, `The Status field is not finished: 3 values wait in ${file}, since ${reason}.`);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), held);
  });
}
