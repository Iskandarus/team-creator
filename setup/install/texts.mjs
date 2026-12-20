// The texts of the kit's pull request and of its commits: the default kit's, installed by its manifest, and those of a kit whose profile copies its files or runs its own installer.

import { CONFIG_FILE } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { isOwnersKit } from '../kit-check/named.mjs';
import { sharedWritten } from '../kit-check/profile/project/places.mjs';
import { SetupError, listedAbove, namedPaths } from '../state.mjs';

const TITLE = 'Install the autopilot kit';
const COPIED_TITLE = 'Install the kit of the team';
const BOARD_TITLE = ' and point it at the board';

const BOARD_ORIGIN = {
  created: "The setup created the GitHub Project of the team and linked it to the\nrepository; the kit's steps find it by this number.",
  existing: "The board the team's configuration names was the project's already\nand is linked to the repository; the kit's steps find it by this\nnumber.",
};
const BOARD_WHY = {
  created: 'The board number points them at the board the setup created and linked to this repository.',
  existing: "The board number points them at the project's own board, which the team's configuration names and which is linked to this repository.",
};
const originOf = (board) => (board.existing ? 'existing' : 'created');

export const boardCommit = (board) => `Point the autopilot at the board, project ${board.number}\n\n${BOARD_ORIGIN[originOf(board)]} The creator's\nrecord holds the new hash of the configuration, so an edit of the\nteam does not take it for the project's.`;

const KIT_BOARD_ORIGIN = {
  created: "The setup created the GitHub Project of the team and linked it to the\nrepository;",
  existing: "The board the kit's configuration names was the project's already\nand is linked to the repository;",
};

/** The message of the commit that writes the number of `board` into `path`, the kit's own configuration. */
export const kitBoardCommit = (board, path) => `Point the kit at the board, project ${board.number}\n\n${KIT_BOARD_ORIGIN[originOf(board)]} the kit finds it by its number in\n${path}. The creator's record holds the new hash of that file, so an\nedit of the team does not take it for the project's.`;

/** The sentence of the kit's pull request on `board`, whose number `path` keeps, none without a board. */
const kitBoardLines = (board, path) => (board == null ? [] : ['', board.existing ? `The board of the team, project ${board.number}, was the project's already and is linked to this repository; \`${path}\` holds its number, so the kit finds it.` : `The setup created the board of the team, project ${board.number}, and linked it to this repository; \`${path}\` holds its number, so the kit finds it.`]);

const manifestCommit = (tag) => `Install the autopilot kit at ${tag} with its lock\n\nThe kit's scripts, form check, hooks and skills; the lock holds the\nsource, the commit and the hash of every kit file, so an update\nrefuses a kit file edited in the project.`;

const copiedCommit = ({ tag, commit }) => `Install the kit at ${tag ?? commit.slice(0, 12)} with its lock\n\nThe files the profile of the kit copies, each at its own path, from\nthe commit ${commit}.\nThe lock holds the source, the commit and the hash of every file\ncopied.`;

const commandCommit = ({ tag, commit, run }) => `Install the kit at ${tag} by its own installer\n\nThe files ${run} wrote into the project after the owner's go.\nThe lock holds the source, the commit ${commit}, which the tag\nheld when the creator checked it, and the hash of every file the\ninstaller created.`;

const COMMITS = { copy: copiedCommit, command: commandCommit };

/** The message of the commit that installs the kit of `target`. */
export const kitCommit = (target) => (COMMITS[target.way] ?? ((kit) => manifestCommit(kit.tag)))(target);

/** The line of a kit the project holds already, by the `marks` of its profile. */
export const presentLine = (marks) => `The kit is in the project already (${marks.join(', ')}): the setup installs nothing of it, and the owner updates it by the kit's own way.`;

/** The line that sends the owner to `command`, the registration step, for a kit with no pull request of the setup to carry its block. */
export const presentRegistrationLine = (command) => `No kit pull request carries the project's registration in the autopilot service: \`${command}\` hands the owner its block and checks it.`;

/** The stop at kit files the project's own ignore rules ignore. */
export const ignoredStop = (paths) => new SetupError(`The kit ships files this project's ignore rules ignore: ${namedPaths(paths)}; nothing of the kit was committed, and the owner stops ignoring them on main and runs the setup again`, listedAbove(paths));

/** The title of the kit's pull request for the kit installed by `way`, naming the board only when the setup points the kit at `board`. */
export const titleOf = ({ way, board }) => `${way === 'copy' || way === 'command' ? COPIED_TITLE : TITLE}${board == null ? '' : BOARD_TITLE}`;

/** The lines that say the kit's task file differs from its hash in the lock by the first tasks the setup appended, none when it appended none. */
const tasksLines = (tasks) => (tasks?.appended > 0 ? ['', `The first tasks of the team are appended to \`${tasks.file}\` in a commit of their own, so it differs from its hash in the lock by those lines.`] : []);

const nextLines = (guide, registration) => [
  '## Next',
  '',
  '- The owner merges this pull request.',
  ...guide.map((line) => `- ${line}`),
  ...(registration.length === 0 ? [] : ['', '### Registering the project in the autopilot service', '', ...registration]),
  '',
];

function manifestBody({ tag, source, commit, board, boardFile = CONFIG_FILE, summary, tasks, guide, registration, loaded = true, updates = true }) {
  const boardPart = board === null ? '' : `, and the number of the project's board, ${board.number}, in \`${boardFile}\``;
  return [
    '## What changed',
    '',
    `The autopilot kit at \`${tag}\` from \`${source}\` with its lock \`${LOCK_FILE}\`${boardPart}. The kit's own line: \`${summary}\`. The team's files and the templates the project already had are kept as they are.`,
    ...tasksLines(tasks),
    '',
    '## Why',
    '',
    `The team runs on the kit: its steps, its form check, its hooks and its skills.${board === null ? '' : ` ${BOARD_WHY[originOf(board)]}`}`,
    '',
    '## How verified',
    '',
    ...(isOwnersKit(source) || commit === undefined ? [] : [`- The creator's static check passed on the kit at \`${commit}\` before any of its code ran, and the lock holds that commit.`]),
    ...(loaded ? [`- The kit's own loader at \`${tag}\` loaded \`${CONFIG_FILE}\` before the setup wrote anything.`] : []),
    ...(updates && isOwnersKit(source) ? [`- \`node scripts/autopilot/kit/kit.mjs update --ref ${tag}\` answers \`already at ${tag}\` once every kit file matches its hash in the lock.`] : []),
    '',
    ...nextLines(guide, registration),
  ].join('\n');
}

function copiedBody({ tag, source, commit, files, shared = [], board, boardFile, tasks, guide, registration }) {
  const pin = tag === null ? `the commit \`${commit}\`` : `\`${tag}\`, the commit \`${commit}\``;
  return [
    ...readFirst(shared, 'copy'),
    '## What changed',
    '',
    `The kit of the team from \`${source}\` at ${pin}: the files its profile copies, ${files.map((path) => `\`${path}\``).join(', ')}, each at its own path, and the lock \`${LOCK_FILE}\` with the hash of each. The team's files are kept as they are.`,
    ...kitBoardLines(board, boardFile),
    ...tasksLines(tasks),
    '',
    '## Why',
    '',
    'The team runs on this kit, as the profile in its team spec describes it.',
    '',
    '## How verified',
    '',
    `- The creator's static check found in the kit at \`${commit}\` everything its profile names before anything of it was copied, and none of its code was run.`,
    `- A branch or a tag of \`${source}\` holds \`${commit}\`, and the lock holds that commit.`,
    '',
    ...nextLines(guide, registration),
  ].join('\n');
}

const listed = (paths) => paths.map((path) => `\`${path}\``).join(', ');

const READ_FIRST = {
  copy: "The kit's profile copies these files, which every agent of the team reads as instructions, rules or MCP servers:",
  command: "The kit's own installer wrote these files, which every agent of the team reads as instructions, rules or MCP servers:",
};

/** The section that opens the kit's pull request with the `shared` files every agent reads that the kit installed by `way` wrote, none when it wrote none. */
const readFirst = (shared, way) => (shared.length === 0 ? [] : ['## Read before the merge', '', READ_FIRST[way], '', ...shared.map((path) => `- \`${path}\``), '']);

/** The line that names the `shared` files every agent reads that the kit's copy wrote. */
export const copiedSharedLine = (shared) => `The kit's copy wrote ${shared.join(', ')}, which every agent of the team reads; read them before the merge.`;

function commandBody({ tag, source, commit, run, files, changed = [], local = [], board, boardFile, tasks, guide, registration }) {
  const alsoChanged = changed.length === 0 ? " The team's files are kept as they are." : ` It also changed ${listed(changed)}, which the project tracked before: read those changes before the merge.`;
  const settings = local.length === 0 ? '' : ` It changed as well ${listed(local)}, local git settings of the clone it ran in, which this pull request does not carry; the setup ran no hook after the installer.`;
  return [
    ...readFirst(sharedWritten(files, changed), 'command'),
    '## What changed',
    '',
    `The kit of the team from \`${source}\` at \`${tag}\`, the commit \`${commit}\`, as its own installer \`${run}\` put it into the project: ${files.length === 0 ? 'no file' : listed(files)}, and the lock \`${LOCK_FILE}\` with the hash of each.${alsoChanged}${settings}`,
    ...kitBoardLines(board, boardFile),
    ...tasksLines(tasks),
    '',
    '## Why',
    '',
    'The team runs on this kit, as the profile in its team spec describes it.',
    '',
    '## How verified',
    '',
    `- The creator's static check found in the kit at \`${commit}\` everything its profile names before its installer ran.`,
    "- The setup ran the installer once, in the project alone and only after the owner's go; it ran none of the steps outside the project, which it printed for the owner.",
    '',
    ...nextLines(guide, registration),
  ].join('\n');
}

const BODIES = { copy: copiedBody, command: commandBody };

/** The body of the kit's pull request for the kit the record holds. */
export const bodyOf = (kit) => (BODIES[kit.way] ?? manifestBody)(kit);
