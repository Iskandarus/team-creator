// The projects of the setup on a kit its spec describes: the loop kit and its fork-only commit, the team built and merged with git kept off the network, and the reads of what the setup left.

import { commonDir, git, projectWithOrigin, runBuild, runPropose, tempFolder } from '../../support.mjs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { namedKitEnvironment } from '../kit-check/named-kit.mjs';
import { BRANCH } from '../named-kit/support.mjs';

export const TITLES = ['Read a CSV file and print its rows', 'Trim the cells', 'Describe the options in the README'];
export const TYPES = ['enhancement', 'enhancement', 'documentation'];

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The bytes of `path` at `ref` of the repository or bare at `cwd`. */
export const bytesAt = (cwd, ref, path) => execFileSync('git', ['show', `${ref}:${path}`], { cwd });

/** The project after a build of `spec` with the default kit's address sent to `standIn`, the propose step and the owner's merge into main. */
export function mergedOn(spec, standIn) {
  const project = projectWithOrigin();
  const { repo } = project;
  const built = runBuild(spec, repo, namedKitEnvironment(process.env, { standIn }).env);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stderr}`);
  const proposed = runPropose(repo, project.env);
  if (proposed.status !== 0) throw new Error(`the propose step failed: ${proposed.stderr}`);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return { ...project, main: git(['rev-parse', 'main'], repo) };
}

/** Adds to the bare of the loop kit `kit` a commit C, the tree of A with loop.sh writing a marker file, held only by refs/fork/1, which the source hides; answers C and the marker. */
export function forkOnlyCommit(kit) {
  const marker = join(tempFolder('copied-kit-marker-'), 'marker');
  const run = (args, input) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: kit.bare, input, encoding: 'utf8' }).trim();
  const blob = run(['hash-object', '-w', '--stdin'], `#!/bin/sh\nprintf ran > "${marker.replaceAll('\\', '/')}"\n`);
  const entries = run(['ls-tree', kit.commit]).split('\n').map((line) => (line.endsWith('\tloop.sh') ? line.replace(/blob [0-9a-f]+/, `blob ${blob}`) : line));
  const commit = run(['commit-tree', run(['mktree'], `${entries.join('\n')}\n`), '-p', kit.commit, '-m', 'loop that marks']);
  run(['update-ref', 'refs/fork/1', commit]);
  run(['config', 'uploadpack.hideRefs', 'refs/fork']);
  return { commit, marker };
}

/** What a second run must leave as it was: main, origin's main, the setup branch and the record of the setup, byte for byte. */
export function heldState({ repo, origin }) {
  return {
    main: git(['rev-parse', 'main'], repo),
    origin: git(['--git-dir', origin, 'rev-parse', 'main'], repo),
    branch: git(['rev-parse', BRANCH], repo),
    file: readFileSync(join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json'), 'utf8'),
  };
}

/** The gh calls of a run with the temp file of a body named alike, so two runs compare. */
export const callsOf = (calls) => calls.map((call) => call.replace(/--body-file \S+/, '--body-file <file>'));

const FILES_LINE = 'kit profile: install.files must name a file for install.way copy.';
const notCopied = (key) => `team spec: kit.profile.capabilities.${key} is held by a file kit.profile.install.files does not copy.`;
const STOP = { name: 'stop word', run: './loop.sh --stop', held: 'loop.sh' };

/** `changes` of the loop profile with a secret in the sentence of its stop word, which no stop may print. */
const withSecret = (changes) => ({ beyond: [{ ...STOP, sentence: 'hunter2 ends the loop.' }], ...changes });

/** The changes of the loop profile whose `copy` does not copy what it names, each with the line that refuses it. */
export const NOT_COPIED = [
  ['install.way copy with no files', withSecret({ install: { way: 'copy' } }), FILES_LINE],
  ['install.way copy with an empty list of files', withSecret({ install: { way: 'copy', files: [] } }), FILES_LINE],
  ['start held by a file it does not copy', withSecret({ install: { way: 'copy', files: ['tasks.md'] }, capabilities: { start: { commands: [{ run: './bin/loop.sh', held: 'bin/loop.sh' }] } } }), notCopied('start')],
  ['the task list in a file it does not copy', withSecret({ install: { way: 'copy', files: ['loop.sh'] } }), notCopied('tasks')],
  ['a part beyond held by a file it does not copy', { beyond: [{ ...STOP, sentence: 'hunter2 ends the loop.', run: './tools/stop.sh', held: 'tools/stop.sh' }] }, 'team spec: kit.profile.beyond[0].held is a file kit.profile.install.files does not copy.'],
];

/** The changes of the loop profile that leave its seeds and the starting text of its configuration out of what it copies. */
export const SEEDS_LEFT_OUT = withSecret({
  install: { way: 'copy', files: ['loop.sh', 'tasks.md'], seeds: ['seeds/notes.md'] },
  capabilities: { config: { files: ['loop.sh'], file: { path: 'loop/config.json', format: 'json', from: 'templates/config.json', values: [] } } },
});
