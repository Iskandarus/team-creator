// The board of the default kit: the one autopilot.config.json names, or one created once; linked, with the card values a stopped run left on disk put back first, the kit's ten statuses in their order, the Agent field and, only with testers, Test on.

import { relative, sep } from 'node:path';
import { useConfig } from '../.kit/kit/scripts/autopilot/config/active.mjs';
import { CONFIG_FILE, validConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { AGENT_FIELD, agentOptions, ensureAgentField } from '../.kit/kit/scripts/autopilot/parallel/agent.mjs';
import { heldFile, readHeld } from '../.kit/kit/scripts/autopilot/parallel/fields/held-values.mjs';
import { finishHeld } from '../.kit/kit/scripts/autopilot/parallel/fields/options.mjs';
import { findField } from '../.kit/kit/scripts/autopilot/parallel/fields/select.mjs';
import { TEST_ON_FIELD, ensureTestOnField, ensureTestOnOptions, hasTesters, testOnOptions } from '../.kit/kit/scripts/autopilot/parallel/fields/test-on.mjs';
import { STATUS, STATUS_FIELD, boardItems, ensureStatuses } from '../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { changedPaths } from '../build/git.mjs';
import { withBoard } from '../build/render/config.mjs';
import { boardPlace, createBoard, hasStatusBoardView, linkToRepository, rewriteOptions, takeBoard, viewGuide } from './board/github.mjs';
import { waitOutRateLimits } from './github/rate-limits.mjs';
import { SetupError } from './state.mjs';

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

function setStatuses(root, say) {
  const field = findField(root, STATUS_FIELD);
  if (!field) throw new SetupError(`The board has no ${STATUS_FIELD} field.`);
  const wanted = Object.values(STATUS);
  const names = (field.options ?? []).map(({ name }) => name);
  if (names.join('\n') === wanted.join('\n')) return;
  if (boardItems(root).length === 0) {
    rewriteOptions(root, field, wanted, say);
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

/** The steps the API cannot take, for the owner to do on the board by hand. */
function boardGuide(board, owner, testers, hasView) {
  const where = boardPlace(board, owner);
  const testOn = hasView
    ? `By hand: ${where}, and in the Fields menu of its Board view, switch on ${TEST_ON_FIELD}: a field the API adds does not show in a view by itself.`
    : `In the Fields menu of that view, switch on ${TEST_ON_FIELD}: a field the API adds does not show in a view by itself.`;
  return [...(hasView ? [] : [viewGuide(board, owner)]), ...(testers ? [testOn] : [])];
}

function boardSteps({ root, raw, spec, record, say }) {
  const held = heldFields(root);
  const at = { owner: raw.project.owner, repository: raw.repository, file: CONFIG_FILE };
  if (!record.state.board) {
    const named = raw.project.number;
    if (named === undefined) createBoard(root, at, spec, record, say);
    else takeBoard(root, at, named, record, say);
  }
  const { board } = record.state;
  linkToRepository(root, at, record, say);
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
