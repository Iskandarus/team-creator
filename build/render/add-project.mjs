// The add-project block of the pull request body: the fields of the service's register script, filled from the team spec.

const MAX_NAME = 40;

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_NAME).replace(/-+$/, '');

export const blockName = (projectName, repository = '') => slug(projectName) || slug(repository.split('/').pop() ?? '');

/** Whether the setup makes or takes a board of the `board` kind, whose number the block can name. */
const setsUpBoard = (board) => board === 'default' || board === 'mapped';

const EMPTY_BOARD = {
  own: '`GITHUB_PROJECT` stays empty: the kit of this team keeps its board in its own way, so the service is given none.',
  none: '`GITHUB_PROJECT` stays empty: the kit of this team has no board, so the service is given none.',
};

const BOARD_TO_COME = "`GITHUB_PROJECT` is empty until the board exists: the creator's setup creates it after the merge, and its registration step hands this block again with the board's number, the one to paste.";

function fields(spec, board) {
  const { project, service } = spec;
  return [
    ['NAME', blockName(project.name, project.repository)],
    ['REPO', project.repository],
    ['GITHUB_PROJECT', setsUpBoard(board) ? project.board?.number ?? '' : ''],
    ['CLIENT_URL_VARIABLE', service.urlVariable],
    ['CLIENT_TOKEN_VARIABLE', service.tokenVariable],
  ];
}

const assignments = (list) => list.map(([key, value]) => `${key}=${value}`);

/** The block of `spec` and the owner's steps around it, for a kit whose board is of the `board` kind of `boardKind`. */
export function addProjectLines(spec, board = 'default') {
  if (spec?.owner?.channel !== 'bot') {
    return ['The project is not registered in the autopilot service: the owner wants the questions of the team in the chat, and nothing reaches a bot. The service can be set up later with the same variables.'];
  }
  const list = fields(spec, board);
  const named = Object.fromEntries(list);
  return [
    'The owner pastes this on the VPS of the autopilot service, from `~/autopilot/deploy`, after checking that `../scripts/add-project` exists there (`ls ../scripts/add-project`); if it does not, the service has not deployed it yet, since `scripts/` reaches the VPS with a deploy. It holds no secret: the bot token and the GitHub token are typed at two prompts that do not echo them, the API token is generated on the VPS, and a field that holds a secret is refused.',
    '',
    '```',
    ...assignments(list).map((line) => `${line} \\`),
    'bash ../scripts/add-project/register.sh',
    '```',
    '',
    `Then the token of the project is shown in the VPS terminal only, to be set as \`${named.CLIENT_TOKEN_VARIABLE}\` on the machine that runs the autopilot (with \`${named.CLIENT_URL_VARIABLE}\` as the address of the service):`,
    '',
    '```',
    `NAME=${named.NAME} CLIENT_TOKEN_VARIABLE=${named.CLIENT_TOKEN_VARIABLE} bash ../scripts/add-project/token.sh`,
    '```',
    '',
    `A new bot is logged out of the cloud once before the restart: \`docker compose run --rm --no-deps service python -m autopilot_service cloud-logout --project ${named.NAME}\`, then \`docker compose up -d\`.`,
    ...(named.GITHUB_PROJECT === '' ? ['', setsUpBoard(board) ? BOARD_TO_COME : EMPTY_BOARD[board]] : []),
  ];
}
