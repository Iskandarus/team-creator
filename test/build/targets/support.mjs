// A target made up beside Claude Code, the commits of a proposal by their files, and the state of a project a refused proposal leaves alone.

import { commonDir, filesUnder, git, specOf } from '../../support.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { teamFiles } from '../../../build/render/files.mjs';
import { claudeCode } from '../../../build/render/targets/claude-code.mjs';
import { validSpec } from '../../../build/spec/validate.mjs';

export const NOTES_FILE = 'notes/team.md';
export const NOTES_COMMIT = 'Add the notes of the team';

/** The target `notes`: one file with a line for each role of the team. */
export const NOTES = {
  name: 'notes',
  files: ({ roles }) => ({ agents: new Map([[NOTES_FILE, roles.map(({ name, folders, duties }) => `${name} (${folders.join(', ')}): ${duties}\n`).join('')]]), rules: new Map() }),
  owns: (path) => path === NOTES_FILE,
  newCommits: [{ paths: ['notes/'], message: NOTES_COMMIT }],
  editCommits: [{ paths: ['notes/'], message: 'Update the notes of the team' }],
  phrases: ['the notes of `notes/`'],
  sections: () => [],
};

export const TARGETS = [claudeCode, NOTES];

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const recordFile = (repo) => join(commonDir(repo), 'autopilot', 'creator', 'build-result.json');

/** Writes `text` to `path` of the project and answers its hash. */
export function put(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
  return sha256(text);
}

/** Writes `files`, a map from a path to its text, into the project, and lists each as written in the build record `record`, the one the project has unless another is given. */
export function addToRecord(repo, files, record = JSON.parse(readFileSync(recordFile(repo), 'utf8'))) {
  const hashes = Object.fromEntries([...files].map(([path, text]) => [path, put(repo, path, text)]));
  const listed = { ...record, written: [...(record.written ?? []), ...files.keys()], hashes: { ...record.hashes, ...hashes } };
  mkdirSync(dirname(recordFile(repo)), { recursive: true });
  writeFileSync(recordFile(repo), JSON.stringify(listed));
}

/** Writes the files of go-cli for both targets into `repo`, with a build record of them. */
export const writeForTargets = (repo) => addToRecord(repo, teamFiles(validSpec(specOf('go-cli')), { targets: TARGETS }), {});

/** The commits `branch` has beside main, oldest first, each with its title and its files. */
export const commitsOf = (repo, branch) => git(['log', '--reverse', '--format=%H', `main..${branch}`], repo).split('\n').map((commit) => ({
  title: git(['show', '-s', '--format=%s', commit], repo),
  files: git(['show', '--format=', '--name-only', commit], repo).split('\n').sort(),
}));

export const titlesOf = (commits) => commits.map(({ title }) => title);

/** What a refused proposal leaves as it was: the branches, HEAD, the index and the bytes of every file. */
export const stateOf = (repo) => ({
  branches: git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'),
  head: git(['rev-parse', 'HEAD'], repo),
  staged: git(['diff', '--cached', '--name-only'], repo),
  files: Object.fromEntries(filesUnder(repo, ['.git']).map((path) => [path, sha256(readFileSync(join(repo, path)))])),
});
