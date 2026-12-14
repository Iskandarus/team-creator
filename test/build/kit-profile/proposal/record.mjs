// The proposal of a team on the default kit as hashes: its two descriptions for every model spec and recorded run, and the message of every commit.
//   node test/build/kit-profile/proposal/record.mjs writes them into record.json, after a change made to these texts on purpose

import { commonDir, emptyRepo, git, removeTempFolders } from '../../../support.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { under } from '../../../../build/branch.mjs';
import { propose } from '../../../../build/propose.mjs';
import { proposalBody } from '../../../../build/render/body.mjs';
import { editCommits, teamCommits } from '../../../../build/render/kit/commits.mjs';
import { editBody } from '../../../../edit/body.mjs';
import { proposeEdit } from '../../../../edit/propose.mjs';
import { SPECS } from '../default-team.mjs';

const CLONE = fileURLToPath(new URL('../../../../', import.meta.url));
const RECORD = fileURLToPath(new URL('./record.json', import.meta.url));

const SEE = '!.claude/agents/';
const STATE = '.autopilot/';
const EDITED = { path: '.claude/agents/core.md', reason: 'git tracks it', against: 'creator', sentences: ['The section `## Rules` would change.'], diff: '-model: sonnet\n+model: opus' };

/** The answer of a build that both descriptions are made from. */
export const BUILD = { kept: ['CLAUDE.md'], readme: 'body', gitignoreAdded: [SEE, STATE], edited: [EDITED] };

/** The lines a build may add to `.gitignore`, each with a message of its own. */
export const ADDED = [[SEE, STATE], [SEE], [STATE]];

/** One path of each commit of a build and of an edit. */
export const EDIT_PATHS = ['.claude/agents/core.md', 'CLAUDE.md', 'docs/workflow/team.md', '.github/pull_request_template.md', 'autopilot.config.json'];
export const BUILD_PATHS = [...EDIT_PATHS, 'README.md'];

export const buildKey = (path, added) => (path === '.gitignore' ? `build commit of ${path} with ${added.join(' ')}` : `build commit of ${path}`);
export const editKey = (path) => `edit commit of ${path}`;

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** The sha256 of both descriptions of each spec, made with `options`. */
export function descriptionHashes(options = {}) {
  return Object.fromEntries(SPECS.map((path) => {
    const given = { spec: readJson(join(CLONE, path)), build: BUILD, form: 'clean', ...options };
    return [path, { 'build description': sha256(proposalBody(given)), 'edit description': sha256(editBody(given)) }];
  }));
}

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
  return sha256(text);
}

const writeAll = (root, paths) => Object.fromEntries(paths.map((path) => [path, write(root, path, '{}\n')]));

/** The sha256 of the message of every commit `branch` has beside main, by the key of its one path. */
function messagesOn(root, branch, keyOf) {
  const commits = git(['log', '--format=%H', `main..${branch}`], root).split('\n');
  return Object.fromEntries(commits.map((commit) => [keyOf(git(['show', '--format=', '--name-only', commit], root)), sha256(git(['show', '-s', '--format=%B', commit], root))]));
}

function builtMessages(added, paths) {
  const root = emptyRepo();
  const hashes = writeAll(root, paths);
  const gitignore = { added, hash: write(root, '.gitignore', `${added.join('\n')}\n`) };
  write(commonDir(root), 'autopilot/creator/build-result.json', JSON.stringify({ written: paths, hashes, gitignore, gitignoreAdded: added }));
  const { branch } = propose(root, 'main');
  return messagesOn(root, branch, (path) => buildKey(path, added));
}

function editedMessages() {
  const root = emptyRepo();
  const hashes = writeAll(root, EDIT_PATHS);
  const { branch } = proposeEdit(root, 'main', { base: git(['rev-parse', 'HEAD'], root), written: EDIT_PATHS, hashes }, null);
  return messagesOn(root, branch, editKey);
}

/** The sha256 of the message of every commit of a build and of an edit, as git holds it after the proposal of a project with no remote. */
export const committedHashes = () => Object.assign({}, ...ADDED.map((added, index) => builtMessages(added, index === 0 ? BUILD_PATHS : ['CLAUDE.md'])), editedMessages());

const messageFor = (groups, path) => groups.find(({ paths }) => under(path, paths)).message;

/** The sha256 of the same messages as the groups give them for the kit of `profile`, the default one for none. */
export function groupHashes(profile) {
  const built = ADDED.flatMap((added) => [...BUILD_PATHS, '.gitignore'].map((path) => [buildKey(path, added), sha256(messageFor(teamCommits(added, profile), path))]));
  const edited = EDIT_PATHS.map((path) => [editKey(path), sha256(messageFor(editCommits(profile), path))]);
  return Object.fromEntries([...built, ...edited]);
}

/** The record as `{<spec>: {<text>: sha256}}`; the messages are the same for every spec. */
export const recorded = () => readJson(RECORD);

/** The texts of each spec in the form of the record. */
export const withMessages = (descriptions, messages) => Object.fromEntries(Object.entries(descriptions).map(([spec, texts]) => [spec, { ...texts, ...messages }]));

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  writeFileSync(RECORD, `${JSON.stringify(withMessages(descriptionHashes(), committedHashes()), null, 2)}\n`);
  removeTempFolders();
}
