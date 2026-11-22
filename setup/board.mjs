// The project's board: created and linked once, with the kit's ten statuses in their order, the Agent field and, only with testers, Test on.

import { useConfig } from '../.kit/kit/scripts/autopilot/config/active.mjs';
import { validConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { AGENT_FIELD, agentOptions, ensureAgentField } from '../.kit/kit/scripts/autopilot/parallel/agent.mjs';
import { graphql } from '../.kit/kit/scripts/autopilot/parallel/fields/graphql.mjs';
import { findField } from '../.kit/kit/scripts/autopilot/parallel/fields/select.mjs';
import { TEST_ON_FIELD, ensureTestOnField, ensureTestOnOptions, hasTesters, testOnOptions } from '../.kit/kit/scripts/autopilot/parallel/fields/test-on.mjs';
import { STATUS, STATUS_FIELD, boardItems, ensureStatuses } from '../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { withBoard } from '../build/render/config.mjs';
import { SetupError, mustGh } from './state.mjs';

const REWRITE = 'mutation($f:ID!,$o:[ProjectV2SingleSelectFieldOptionInput!]!){updateProjectV2Field(input:{fieldId:$f,singleSelectOptions:$o}){projectV2Field{... on ProjectV2SingleSelectField{id}}}}';
const SHELL_SAFE = /^[^"%^&|<>\r\n]+$/;

function createBoard(root, raw, spec, { state, save }, say) {
  const { owner } = raw.project;
  const title = SHELL_SAFE.test(spec.project.name) ? spec.project.name : raw.repository.split('/')[1];
  const created = JSON.parse(mustGh(['project', 'create', '--owner', owner, '--title', title, '--format', 'json'], root));
  if (!Number.isInteger(created.number) || created.number < 1) throw new SetupError('gh project create answered no board number');
  state.board = { number: created.number, id: created.id ?? null, url: created.url ?? null, linked: false };
  save();
  say(`Created the board: project ${created.number} of ${owner}, "${title}".`);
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
  if ((field.options ?? []).map(({ name }) => name).join('\n') === wanted.join('\n')) return;
  if (boardItems(root).length === 0) {
    graphql(root, REWRITE, { f: field.id, o: wanted.map((name) => ({ name, color: 'GRAY', description: '' })) });
    say(`Set the ${STATUS_FIELD} options of the board to ${wanted.join(', ')}.`);
    return;
  }
  const { added, waiting, refused } = ensureStatuses(root);
  if (added.length > 0) say(`Added the ${STATUS_FIELD} options ${added.join(', ')}; the board has cards, so its other options stay.`);
  if (waiting || refused) throw new SetupError(`The ${STATUS_FIELD} field is not finished: ${refused ?? `${waiting.left} values wait in ${waiting.file}`}.`);
}

function setAgents(root, say) {
  const agent = ensureAgentField(root);
  if (agent.created) say(`Added the ${AGENT_FIELD} field with ${agentOptions().join(', ')}.`);
  if (agent.added.length > 0) say(`Added the ${AGENT_FIELD} options ${agent.added.join(', ')}.`);
  if (agent.waiting || agent.refused) throw new SetupError(`The ${AGENT_FIELD} field is not finished: ${agent.refused ?? `${agent.waiting.left} values wait in ${agent.waiting.file}`}.`);
}

function setTestOn(root, say) {
  if (!hasTesters()) return;
  if (ensureTestOnField(root)) {
    say(`Added the ${TEST_ON_FIELD} field with ${testOnOptions().join(', ')}.`);
    return;
  }
  const { added, waiting, refused } = ensureTestOnOptions(root);
  if (added.length > 0) say(`Added the ${TEST_ON_FIELD} options ${added.join(', ')}.`);
  if (waiting || refused) throw new SetupError(`The ${TEST_ON_FIELD} field is not finished: ${refused ?? `${waiting.left} values wait in ${waiting.file}`}.`);
}

/** The steps the API cannot take, for the owner to do on the board by hand. */
function boardGuide(board, owner, testers) {
  const where = board.url ? `open ${board.url}` : `open project ${board.number} of ${owner} on GitHub`;
  return [
    `By hand, since the API cannot make a view: ${where}, add a view with New view, choose its Board layout and group it by ${STATUS_FIELD}, so every card stands in the column of its status.`,
    ...(testers ? [`In the Fields menu of that view, switch on ${TEST_ON_FIELD}: a field the API adds does not show in a view by itself.`] : []),
  ];
}

/** Creates and links the board unless the record holds one, makes its fields what the kit reads, and answers it with the owner's steps by hand. */
export function setUpBoard({ root, raw, spec, record, say }) {
  if (!record.state.board) createBoard(root, raw, spec, record, say);
  const { board } = record.state;
  if (!board.linked) linkBoard(root, raw, record, say);
  useConfig(validConfig(withBoard(raw, board.number)));
  setStatuses(root, say);
  setAgents(root, say);
  setTestOn(root, say);
  const guide = boardGuide(board, raw.project.owner, hasTesters());
  for (const line of guide) say(line);
  return { board, guide };
}
