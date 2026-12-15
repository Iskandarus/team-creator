// The steps on a GitHub Project that any board of the setup takes: created once or taken from the file that names it, linked to the repository, its Status options rewritten while it has no cards, and the owner's steps the API cannot take.

import { graphql } from '../../.kit/kit/scripts/autopilot/parallel/fields/graphql.mjs';
import { STATUS_FIELD } from '../../.kit/kit/scripts/autopilot/parallel/project.mjs';
import { gh } from '../../build/git.mjs';
import { waitingOut } from '../github/rate-limits.mjs';
import { SetupError, lastLine, mustGh } from '../state.mjs';

const REWRITE = 'mutation($f:ID!,$o:[ProjectV2SingleSelectFieldOptionInput!]!){updateProjectV2Field(input:{fieldId:$f,singleSelectOptions:$o}){projectV2Field{... on ProjectV2SingleSelectField{id}}}}';
const VIEWS = 'query($p:ID!){node(id:$p){... on ProjectV2{views(first:50){nodes{layout verticalGroupByFields(first:5){nodes{... on ProjectV2FieldCommon{name}}}}}}}}';
const SHELL_SAFE = /^[^"%^&|<>\r\n]+$/;

/** Creates the board of `spec` for `at`, the owner and the repository of the board, and records it unlinked. */
export function createBoard(root, at, spec, { state, save }, say) {
  const title = SHELL_SAFE.test(spec.project.name) ? spec.project.name : at.repository.split('/')[1];
  const created = JSON.parse(mustGh(['project', 'create', '--owner', at.owner, '--title', title, '--format', 'json'], root));
  if (!Number.isInteger(created.number) || created.number < 1) throw new SetupError('gh project create answered no board number');
  state.board = { number: created.number, id: created.id ?? null, url: created.url ?? null, linked: false };
  save();
  say(`Created the board: project ${created.number} of ${at.owner}, "${title}".`);
}

/** Takes board `number` of `at.owner`, which `at.file` names, and records it as the project's own. */
export function takeBoard(root, at, number, { state, save }, say) {
  const args = ['project', 'view', String(number), '--owner', at.owner, '--format', 'json'];
  const read = waitingOut('project view', () => gh(args, root));
  if (!read.ok) throw new SetupError(`${at.file} names board ${number} of ${at.owner}, and gh cannot read it: ${lastLine(read.stderr || read.stdout)} Nothing was written.`);
  const board = JSON.parse(read.stdout);
  state.board = { number, id: board.id ?? null, url: board.url ?? null, existing: true };
  save();
  say(`Took the board ${at.file} names: project ${number} of ${at.owner}, "${board.title}".`);
}

const linkedBoards = (root, repository) => (JSON.parse(mustGh(['repo', 'view', repository, '--json', 'projectsV2'], root)).projectsV2?.Nodes ?? []).map(({ number }) => number);

/** Links the recorded board to `at.repository` unless the record or GitHub says it is linked already. */
export function linkToRepository(root, at, { state, save }, say) {
  if (state.board.linked === undefined) {
    state.board.linked = linkedBoards(root, at.repository).includes(state.board.number);
    save();
  }
  if (state.board.linked) return;
  mustGh(['project', 'link', String(state.board.number), '--owner', at.owner, '--repo', at.repository], root);
  state.board.linked = true;
  save();
  say(`Linked the board to ${at.repository}.`);
}

/** Makes `wanted` the options of the select `field` of a board with no cards, in their order; says what they were in place of. */
export function rewriteOptions(root, field, wanted, say) {
  const names = (field.options ?? []).map(({ name }) => name);
  graphql(root, REWRITE, { f: field.id, o: wanted.map((name) => ({ name, color: 'GRAY', description: '' })) });
  say(`Set the ${field.name} options of the board to ${wanted.join(', ')}${names.length > 0 ? `, in place of ${names.join(', ')}` : ''}.`);
}

/** Whether the board has a view of the Board layout whose columns are its Status; false when the API cannot tell. */
export function hasStatusBoardView(root, board) {
  if (!board.id) return false;
  try {
    const views = graphql(root, VIEWS, { p: board.id }).data?.node?.views?.nodes ?? [];
    return views.some((view) => view.layout === 'BOARD_LAYOUT' && (view.verticalGroupByFields?.nodes ?? []).some((field) => field?.name === STATUS_FIELD));
  } catch {
    return false;
  }
}

/** Where the owner finds `board` of `owner` on GitHub. */
export const boardPlace = (board, owner) => (board.url ? `open ${board.url}` : `open project ${board.number} of ${owner} on GitHub`);

/** The owner's step by hand when the board has no view whose columns are its Status, which the API cannot make. */
export const viewGuide = (board, owner) => `By hand, since the API cannot make a view: ${boardPlace(board, owner)}, add a view with New view, choose its Board layout and group it by ${STATUS_FIELD}, so every card stands in the column of its status.`;
