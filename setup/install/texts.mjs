// The texts of the kit's pull request and of its commits: the default kit's, installed by its manifest, and those of a kit whose profile copies its files.

import { CONFIG_FILE } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { LOCK_FILE } from '../../.kit/kit/scripts/autopilot/kit/project.mjs';
import { isOwnersKit } from '../kit-check/named.mjs';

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

const manifestCommit = (tag) => `Install the autopilot kit at ${tag} with its lock\n\nThe kit's scripts, form check, hooks and skills; the lock holds the\nsource, the commit and the hash of every kit file, so an update\nrefuses a kit file edited in the project.`;

const copiedCommit = ({ tag, commit }) => `Install the kit at ${tag ?? commit.slice(0, 12)} with its lock\n\nThe files the profile of the kit copies, each at its own path, from\nthe commit ${commit}.\nThe lock holds the source, the commit and the hash of every file\ncopied.`;

/** The message of the commit that installs the kit of `target`. */
export const kitCommit = (target) => (target.way === 'copy' ? copiedCommit(target) : manifestCommit(target.tag));

/** The title of the kit's pull request for the kit installed by `way`, naming the board only when the setup points the kit at `board`. */
export const titleOf = ({ way, board }) => `${way === 'copy' ? COPIED_TITLE : TITLE}${board == null ? '' : BOARD_TITLE}`;

const nextLines = (guide, registration) => [
  '## Next',
  '',
  '- The owner merges this pull request.',
  ...guide.map((line) => `- ${line}`),
  ...(registration.length === 0 ? [] : ['', '### Registering the project in the autopilot service', '', ...registration]),
  '',
];

function manifestBody({ tag, source, commit, board, summary, guide, registration, loaded = true, updates = true }) {
  const boardPart = board === null ? '' : `, and the number of the project's board, ${board.number}, in \`${CONFIG_FILE}\``;
  return [
    '## What changed',
    '',
    `The autopilot kit at \`${tag}\` from \`${source}\` with its lock \`${LOCK_FILE}\`${boardPart}. The kit's own line: \`${summary}\`. The team's files and the templates the project already had are kept as they are.`,
    '',
    '## Why',
    '',
    `The team runs on the kit: its steps, its form check, its hooks and its skills.${board === null ? '' : ` ${BOARD_WHY[originOf(board)]}`}`,
    '',
    '## How verified',
    '',
    ...(isOwnersKit(source) || commit === undefined ? [] : [`- The creator's static check passed on the kit at \`${commit}\` before any of its code ran, and the lock holds that commit.`]),
    ...(loaded ? [`- The kit's own loader at \`${tag}\` loaded \`${CONFIG_FILE}\` before the setup wrote anything.`] : []),
    ...(updates ? [`- \`node scripts/autopilot/kit/kit.mjs update --ref ${tag}\` answers \`already at ${tag}\` once every kit file matches its hash in the lock.`] : []),
    '',
    ...nextLines(guide, registration),
  ].join('\n');
}

function copiedBody({ tag, source, commit, files, guide, registration }) {
  const pin = tag === null ? `the commit \`${commit}\`` : `\`${tag}\`, the commit \`${commit}\``;
  return [
    '## What changed',
    '',
    `The kit of the team from \`${source}\` at ${pin}: the files its profile copies, ${files.map((path) => `\`${path}\``).join(', ')}, each at its own path, and the lock \`${LOCK_FILE}\` with the hash of each. The team's files are kept as they are.`,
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

/** The body of the kit's pull request for the kit the record holds. */
export const bodyOf = (kit) => (kit.way === 'copy' ? copiedBody(kit) : manifestBody(kit));
