// The kits a team spec names in the build's tests: the fork, an unfit kit and a moved tag, and the build run with git kept off the owner's kit and a temp folder of its own.

import { CLONE, commonDir, git, projectWithOrigin, runBuild, runPropose, tempFolder } from '../../support.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fakeKit, kitWork, markModules, swap } from './support.mjs';

export const OWNERS_SPELLINGS = ['https://github.com/Iskandarus/autopilot-kit', 'https://github.com/Iskandarus/autopilot-kit.git', 'git@github.com:Iskandarus/autopilot-kit.git'];
export const TEMPLATE_SEEDS = ['.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];
export const TEST_CASES = 'docs/workflow/test-cases.md';
export const FORK_TEMPLATE_LINE = 'Fork: this template comes from the fork kit.';
export const FORK_NOTES_LINE = 'The fork keeps its own notes below.';
export const NO_DEVICE_LINE = '  - This project has no device level: every case is `unit` or `integration`.';
export const RELAY = 'kit/scripts/autopilot/relay.mjs';
export const SKILL = 'kit/scripts/autopilot/skill.mjs';
export const LOADER = 'kit/scripts/autopilot/config/load.mjs';
export const TEST_TAKE_LINE = /^ {2}'test-take': .*\r?\n/m;

const lf = (text) => text.replace(/\r\n/g, '\n');

/** The pinned kit's seeds as the kit repository keeps them, with LF line ends, then the fork's own lines and module. */
function forkChange(tree) {
  for (const path of [...TEMPLATE_SEEDS, TEST_CASES]) tree.edit(`kit/${path}`, lf);
  tree.edit('kit/.github/pull_request_template.md', (text) => `${text}${FORK_TEMPLATE_LINE}\n`);
  tree.edit(`kit/${TEST_CASES}`, (text) => `${text}${FORK_NOTES_LINE}\n`);
  tree.write('kit/scripts/autopilot/fork-note.mjs', 'export const fork = true;\n');
}

/** The fork tagged v3, its tree then changed by `change`: its bare source, its file URL and its tagged commit. */
export const forkKit = (change = () => {}) =>
  fakeKit('v3', {
    change: (tree) => {
      forkChange(tree);
      change(tree);
    },
  });

/** A kit tagged v1 with relay.mjs and the test-take step deleted and the marker prefix on every module under kit/scripts/. */
export const unfitKit = (marker) => fakeKit('v1', {
  change: (tree) => {
    tree.remove(RELAY);
    tree.edit(SKILL, (text) => swap(text, TEST_TAKE_LINE, ''));
    markModules(tree, 'kit/scripts/', marker);
  },
});

/** Moves the tag v3 of `kit` to a commit of the fork without relay.mjs and with the marker prefix in load.mjs. */
export function moveForkTag(kit, marker) {
  const work = kitWork({
    change: (tree) => {
      forkChange(tree);
      tree.remove(RELAY);
      markModules(tree, LOADER, marker);
    },
  });
  git(['fetch', '-q', work, '+main:refs/heads/moved'], kit.bare);
  git(['tag', '-f', 'v3', 'refs/heads/moved'], kit.bare);
}

/** The bytes of the project path `path` of the kit's seeds at `ref` of the bare source `bare`. */
export const seedAt = (bare, ref, path) => execFileSync('git', ['show', `${ref}:kit/${path}`], { cwd: bare });

/** The text of the pinned `.kit/kit/<path>` with CRLF line ends read as LF, as the build reads it. */
export const pinnedSeed = (path) => lf(readFileSync(join(CLONE, '.kit', 'kit', path), 'utf8'));

/** The environment of a child: every spelling of the owner's kit and `also` sent to `standIn` (by default a bare that does not exist), only file transport, and TEMP, TMP and TMPDIR a fresh empty folder. */
export function namedKitEnvironment(base = process.env, { standIn, also = [] } = {}) {
  const folder = tempFolder('named-kit-env-');
  const global = join(folder, 'global.gitconfig');
  const target = standIn ?? pathToFileURL(join(folder, 'no-such-kit.git')).href;
  for (const spelling of [...OWNERS_SPELLINGS, ...also]) git(['config', '--file', global, '--add', `url.${target}.insteadOf`, spelling], folder);
  const temp = join(folder, 'temp');
  mkdirSync(temp);
  const env = { ...base, GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: 'file', TEMP: temp, TMP: temp, TMPDIR: temp };
  return { env, temp };
}

/** Runs the build of `spec` on `repo` in a named-kit environment, with `options` as namedKitEnvironment takes them; answers what it printed and what it left in its temp folder. */
export function runNamedBuild(spec, repo, options = {}) {
  const { env, temp } = namedKitEnvironment(process.env, options);
  const run = runBuild(spec, repo, env);
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, left: readdirSync(temp) };
}

/** The project after a named-kit build of `spec`, the propose step and the owner's merge of the team into main. */
export function mergedNamedProject(spec) {
  const project = projectWithOrigin();
  const { repo } = project;
  const built = runNamedBuild(spec, repo);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stderr}`);
  const proposed = runPropose(repo, project.env);
  if (proposed.status !== 0) throw new Error(`the propose step failed: ${proposed.stderr}`);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return project;
}

export const statusOf = (repo) => git(['status', '--porcelain', '--untracked-files=all'], repo);

export const creatorFolder = (repo) => join(commonDir(repo), 'autopilot');

/** The spec copy the build kept in the common folder of `repo`. */
export const specCopy = (repo) => JSON.parse(readFileSync(join(creatorFolder(repo), 'creator', 'team-spec.json'), 'utf8'));

export const hasCreatorFolder = (repo) => existsSync(creatorFolder(repo));
