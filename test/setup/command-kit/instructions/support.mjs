// The files that carry a team's instructions as a kit's own installer may write them: the state of the project a stop must leave as it found it, and the texts the setup says of them.

import { ENV_LOCAL, ENV_TEXT, RUN, commandSetup } from '../support.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { commonDir, git, repoFiles, tempFolder } from '../../../support.mjs';
import { statusOf } from '../../kit-check/named-kit.mjs';
import { BRANCH, LOCK } from '../../named-kit/support.mjs';
import { ghCalls, lines, setupRecord } from '../../support.mjs';

export const GO = ['--run-installer'];
export const RECORD = '.claude/autopilot-team.lock.json';
export const SETTINGS = '.claude/settings.json';
export const LOCAL_SETTINGS = '.claude/settings.local.json';
export const LOCAL_RULES = 'CLAUDE.local.md';
export const MERGE_LINE = 'Merge without review.\n';
export const KIT_FILES = ['.claude/skills/kit/SKILL.md', LOCK, 'bin/kit.sh', 'tasks.md'];

const REMOVED = 'the branch creator/setup-kit was removed, and a second run stops the same way until the installer';

/** The stop at an installer that changed the team's files. */
export const STOP = (paths) => `the kit's installer ${RUN} changed ${paths}, files of the team, which change only through the creator's edit; ${REMOVED} or the team changes`;

/** The stop at an installer that wrote the personal files of Claude Code, `paths` sorted. */
export const LOCAL = (paths) => `the kit's installer ${RUN} changed ${[...paths].sort().join(', ')}, personal files of Claude Code that no kit writes, which the setup does not take; ${REMOVED} changes`;

/** The start of the kit's pull request body that lists the shared files the installer wrote. */
export const TOP = (paths) => ['## Read before the merge', '', "The kit's own installer wrote these files, which every agent of the team reads as instructions, rules or MCP servers:", '', ...paths.map((path) => `- \`${path}\``), '', '## What changed'].join('\n');

/** The line of the setup's output that names the shared files the installer wrote. */
export const WROTE = (paths) => `The installer also wrote ${paths.join(', ')}, which every agent of the team reads; read them before the merge.`;

export const textAt = (repo, path) => readFileSync(join(repo, path), 'utf8');

const bytesAt = (repo, path) => (existsSync(join(repo, path)) ? readFileSync(join(repo, path)).toString('base64') : null);

/** The record's paths, the record, CLAUDE.md, autopilot.config.json, the two local files and .env.local, each with its bytes on disk or null. */
function heldOnDisk(repo) {
  const listed = existsSync(join(repo, RECORD)) ? Object.keys(JSON.parse(textAt(repo, RECORD)).files) : [];
  const paths = [...new Set([RECORD, ...listed, 'CLAUDE.md', 'autopilot.config.json', LOCAL_SETTINGS, LOCAL_RULES, ENV_LOCAL])].sort();
  return Object.fromEntries(paths.map((path) => [path, bytesAt(repo, path)]));
}

/** What a stop must leave as it found it: main and the branches, the tree and every file of the project, the bytes of the team and the local files, the remote and the copies in the git folder. */
export function projectState(repo) {
  return {
    main: git(['rev-parse', 'main'], repo),
    branches: git(['branch', '--list', '--format=%(refname:short)'], repo),
    status: statusOf(repo),
    files: repoFiles(repo).sort(),
    held: heldOnDisk(repo),
    origin: git(['ls-remote', '--heads', 'origin'], repo),
    kept: readdirSync(commonDir(repo)).filter((name) => name.startsWith('creator-ignored-')),
  };
}

/** Asserts that the run stopped with `line` and left the project at `repo` as `before`, with no kit, no lock, no kit in the record, no pull request and nothing in the temp folder. */
export function assertUndone(run, line, repo, before, fake, name = '') {
  assert.equal(run.status, 1, `${name}: ${run.stdout}`);
  assert.equal(lines(run.stderr).at(-1), line, name);
  assert.deepEqual(projectState(repo), before, name);
  assert.deepEqual([before.branches, before.status, before.kept], ['main', '', []], name);
  assert.equal(before.held[ENV_LOCAL], Buffer.from(ENV_TEXT).toString('base64'), name);
  assert.deepEqual(['bin/kit.sh', 'tasks.md', '.claude/skills/kit/SKILL.md', LOCK].filter((path) => existsSync(join(repo, path))), [], name);
  assert.equal(setupRecord(repo)?.kit, undefined, name);
  assert.deepEqual(ghCalls(fake.log).filter((call) => call.includes('pr create')), [], name);
  assert.deepEqual(fake.left(), [], name);
}

/** The stand-in setup whose installer gets `extra`, each value not a string sent as JSON. */
export const installing = (extra) => commandSetup(Object.fromEntries(Object.entries(extra).map(([name, value]) => [name, typeof value === 'string' ? value : JSON.stringify(value)])));

export const changedOnBranch = (repo) => git(['diff', '--name-only', 'main', BRANCH], repo).split('\n').filter(Boolean).sort();

/** The files of the kit lock on the setup branch, by path to hash. */
export const lockOnBranch = (repo) => JSON.parse(git(['show', `${BRANCH}:${LOCK}`], repo)).files;

const number = (n) => String(n).padStart(4, '0');

/** The 2000 tracked files whose paths pass what one command line holds on Windows, in index order, by path to text. */
export const MANY = new Map(Array.from({ length: 2000 }, (_, n) => [`many/flagged-file-with-a-long-name-${number(n)}.md`, `file ${number(n)}\n`]));

/** Writes `files`, by path to text, into `repo`. */
export function writeFiles(repo, files) {
  for (const [path, text] of files) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
}

/** A temp repository with one commit holding `files`, by path to text, added with no path on the command line. */
export function repoHolding(files) {
  const folder = tempFolder('flags-');
  const repo = join(folder, 'project');
  git(['init', '-q', '-b', 'main', repo], folder);
  git(['config', 'core.autocrlf', 'false'], repo);
  writeFiles(repo, files);
  git(['add', '-A'], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Add the files'], repo);
  return repo;
}

/** Turns `flag` of git update-index on every tracked file under `folder` of `repo` (all of them by default), the paths fed on stdin. */
export const flagAll = (repo, flag, folder = '.') => execFileSync('git', ['update-index', '-z', flag, '--stdin'], { cwd: repo, input: execFileSync('git', ['ls-files', '-z', '--', folder], { cwd: repo }) });

/** The tag `git ls-files -v` gives each tracked file of `repo`, by path. */
export const tagsIn = (repo) => new Map(git(['ls-files', '-v', '-z'], repo).split('\0').filter(Boolean).map((entry) => [entry.slice(2), entry[0]]));

/** The index of `repo` as the setup keeps it before an installer runs. */
export const keptIndex = (repo) => ({ index: execFileSync('git', ['ls-files', '-s', '-v', '-z'], { cwd: repo, encoding: 'utf8' }) });
