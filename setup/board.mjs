// The project's board: the one the configuration names, or one created once; linked, with the card values a stopped run left on disk put back first, the kit's ten statuses in their order, the Agent field and, only with testers, Test on.

import { relative, sep } from 'node:path';
import { useConfig } from '../.kit/kit/scripts/autopilot/config/active.mjs';
import { CONFIG_FILE, validConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { AGENT_FIELD, agentOptions, ensureAgentField } from '../.kit/kit/scripts/autopilot/parallel/agent.mjs';
import { graphql } from '../.kit/kit/scripts/autopilot/parallel/fields/graphql.mjs';
import { heldFile, readHeld } from '../.kit/kit/scripts/autopilot/parallel/fields/held-values.mjs';
import { finishHeld } from '../.kit/kit/scripts/autopilot/parallel/fields/options.mjs';
import { findField } from '../.kit/kit/scripts/autopilot/parallel/fields/select.mjs';
import { TEST_ON_FIELD, ensureTestOnField, ensureTestOnOptions, hasTesters, testOnOptions } from '../.kit/kit/scripts/autopilot/parallel/fields/test-on.mjs';
import { STATUS, STATUS_FIELD, boardItems, ensureStatuses } from '../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { changedPaths, gh } from '../build/git.mjs';
import { withBoard } from '../build/render/config.mjs';
import { waitOutRateLimits, waitingOut } from './github/rate-limits.mjs';
import { SetupError, lastLine, mustGh } from './state.mjs';

const REWRITE = 'mutation($f:ID!,$o:[ProjectV2SingleSelectFieldOptionInput!]!){updateProjectV2Field(input:{fieldId:$f,singleSelectOptions:$o}){projectV2Field{... on ProjectV2SingleSelectField{id}}}}';
const VIEWS = 'query($p:ID!){node(id:$p){... on ProjectV2{views(first:50){nodes{layout verticalGroupByFields(first:5){nodes{... on ProjectV2FieldCommon{name}}}}}}}}';
const SHELL_SAFE = /^[^"%^&|<>\r\n]+$/;
const HELD_FIELDS = [STATUS_FIELD, AGENT_FIELD, TEST_ON_FIELD];

const heldPath = (root, name) => relative(root, heldFile(root, name)).split(sep).join('/');

/** The paths in the project, relative to it, of the files where the kit holds the card values of the board's fields. */
export const heldPaths = (root) => HELD_FIELDS.map((name) => heldPath(root, name));

/** The paths `git status` lists in the project, less the untracked files of card values the kit holds for the board's fields. */
export function changesBesideHeld(root) {
  const held = heldPaths(root);
  return changedPaths(root).filter(({ path, untracked }) => !(untracked && held.includes(path))).map(({ path }) => path);
}

const since = (reason) => (reason ? `, since ${reason.replace(/\.$/, '')}` : '');

function stopUnfinished(name, { waiting, refused }) {
  if (waiting || refused) throw new SetupError(`The ${name} field is not finished: ${refused ?? `${waiting.left} values wait in ${waiting.file}${since(waiting.reason)}`}.`);
}

/** The fields whose card values wait on disk; a file that does not hold them stops the step with the kit's own line. */
function heldFields(root) {
  try {
    return HELD_FIELDS.filter((name) => readHeld(root, name) !== null);
  } catch (error) {
    throw new SetupError(error.message);
  }
}

/** Puts back the card values a stopped run left on disk for each of `names` the board has a field for, before any option changes. */
function finishWaiting(root, names, say) {
  for (const name of names) {
    const field = findField(root, name);
    if (!field) {
      say(`The board has no ${name} field, so the card values in ${heldPath(root, name)} stay there.`);
      continue;
    }
    stopUnfinished(name, { waiting: finishHeld(root, field) });
    say(`Put back the ${name} values a stopped run left in ${heldPath(root, name)}.`);
  }
}

function createBoard(root, raw, spec, { state, save }, say) {
  const { owner } = raw.project;
  const title = SHELL_SAFE.test(spec.project.name) ? spec.project.name : raw.repository.split('/')[1];
  const created = JSON.parse(mustGh(['project', 'create', '--owner', owner, '--title', title, '--format', 'json'], root));
  if (!Number.isInteger(created.number) || created.number < 1) throw new SetupError('gh project create answered no board number');
  state.board = { number: created.number, id: created.id ?? null, url: created.url ?? null, linked: false };
  save();
  say(`Created the board: project ${created.number} of ${owner}, "${title}".`);
}

const linkedBoards = (root, repository) => (JSON.parse(mustGh(['repo', 'view', repository, '--json', 'projectsV2'], root)).projectsV2?.Nodes ?? []).map(({ number }) => number);

function takeBoard(root, raw, number, { state, save }, say) {
  const { owner } = raw.project;
  const args = ['project', 'view', String(number), '--owner', owner, '--format', 'json'];
  const read = waitingOut('project view', () => gh(args, root));
  if (!read.ok) throw new SetupError(`${CONFIG_FILE} names board ${number} of ${owner}, and gh cannot read it: ${lastLine(read.stderr || read.stdout)} Nothing was written.`);
  const board = JSON.parse(read.stdout);
  state.board = { number, id: board.id ?? null, url: board.url ?? null, existing: true };
  save();
  say(`Took the board ${CONFIG_FILE} names: project ${number} of ${owner}, "${board.title}".`);
}

/** Records whether the board is linked to the repository, unless the record already says. */
function settleLinked(root, raw, { state, save }) {
  if (state.board.linked !== undefined) return;
  state.board.linked = linkedBoards(root, raw.repository).includes(state.board.number);
  save();
}

function linkBoard(root, raw, { state, save }, say) {
  mustGh(['project', 'link', String(state.board.number), '--owner', raw.project.owner, '--repo', raw.repository], root);
  state.board.linked = true;
  save();
  say(`Linked the board to ${raw.repository}.`);
}

function setStatuses(root, say) {
  const field = findField(root, STATUS_FIELD);
  if (!field) throw new SetupError(`The board has no ${STATUS_FIELD} field.`);
  const wanted = Object.values(STATUS);
  const names = (field.options ?? []).map(({ name }) => name);
  if (names.join('\n') === wanted.join('\n')) return;
  if (boardItems(root).length === 0) {
    graphql(root, REWRITE, { f: field.id, o: wanted.map((name) => ({ name, color: 'GRAY', description: '' })) });
    say(`Set the ${STATUS_FIELD} options of the board to ${wanted.join(', ')}${names.length > 0 ? `, in place of ${names.join(', ')}` : ''}.`);
    return;
  }
  const { added, waiting, refused } = ensureStatuses(root);
  if (added.length > 0) say(`Added the ${STATUS_FIELD} options ${added.join(', ')}.`);
  const kept = names.filter((name) => !wanted.includes(name));
  if (kept.length > 0 && !refused) say(`The board has cards, so its own ${STATUS_FIELD} options ${kept.join(', ')} stay beside the kit's ten.`);
  stopUnfinished(STATUS_FIELD, { waiting, refused });
}

function setAgents(root, say) {
  const agent = ensureAgentField(root);
  if (agent.created) say(`Added the ${AGENT_FIELD} field with ${agentOptions().join(', ')}.`);
  if (agent.added.length > 0) say(`Added the ${AGENT_FIELD} options ${agent.added.join(', ')}.`);
  stopUnfinished(AGENT_FIELD, agent);
}

function setTestOn(root, say) {
  if (!hasTesters()) return;
  if (ensureTestOnField(root)) {
    say(`Added the ${TEST_ON_FIELD} field with ${testOnOptions().join(', ')}.`);
    return;
  }
  const options = ensureTestOnOptions(root);
  if (options.added.length > 0) say(`Added the ${TEST_ON_FIELD} options ${options.added.join(', ')}.`);
  stopUnfinished(TEST_ON_FIELD, options);
}

/** Whether the board has a view of the Board layout whose columns are its Status; false when the API cannot tell. */
function hasStatusBoardView(root, board) {
  if (!board.id) return false;
  try {
    const views = graphql(root, VIEWS, { p: board.id }).data?.node?.views?.nodes ?? [];
    return views.some((view) => view.layout === 'BOARD_LAYOUT' && (view.verticalGroupByFields?.nodes ?? []).some((field) => field?.name === STATUS_FIELD));
  } catch {
    return false;
  }
}

/** The steps the API cannot take, for the owner to do on the board by hand. */
function boardGuide(board, owner, testers, hasView) {
  const where = board.url ? `open ${board.url}` : `open project ${board.number} of ${owner} on GitHub`;
  const addView = `By hand, since the API cannot make a view: ${where}, add a view with New view, choose its Board layout and group it by ${STATUS_FIELD}, so every card stands in the column of its status.`;
  const testOn = hasView
    ? `By hand: ${where}, and in the Fields menu of its Board view, switch on ${TEST_ON_FIELD}: a field the API adds does not show in a view by itself.`
    : `In the Fields menu of that view, switch on ${TEST_ON_FIELD}: a field the API adds does not show in a view by itself.`;
  return [...(hasView ? [] : [addView]), ...(testers ? [testOn] : [])];
}

function boardSteps({ root, raw, spec, record, say }) {
  const held = heldFields(root);
  if (!record.state.board) {
    const named = raw.project.number;
    if (named === undefined) createBoard(root, raw, spec, record, say);
    else takeBoard(root, raw, named, record, say);
  }
  const { board } = record.state;
  settleLinked(root, raw, record);
  if (!board.linked) linkBoard(root, raw, record, say);
  useConfig(validConfig(withBoard(raw, board.number)));
  finishWaiting(root, held, say);
  setStatuses(root, say);
  setAgents(root, say);
  setTestOn(root, say);
  const guide = boardGuide(board, raw.project.owner, hasTesters(), hasStatusBoardView(root, board));
  for (const line of guide) say(line);
  return { board, guide };
}

/** Takes the board the configuration names or creates one unless the record holds a board, links it, puts back the card values a stopped run left, makes its fields what the kit reads, and answers it with the owner's steps by hand; every gh call waits out rate limits, pausing with `sleep`. */
export function setUpBoard({ sleep, ...step }) {
  const restore = waitOutRateLimits({ say: step.say, sleep });
  try {
    return boardSteps(step);
  } finally {
    restore();
  }
}
