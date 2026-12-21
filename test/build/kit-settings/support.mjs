// Kits with a setting cut out of the two files that show it, a project that holds such a kit, and the build and the list of the settings run with git kept off the owner's kit.

import { CLONE, KIT, commonDir, filesUnder, git, pinnedKitSource, projectWithOrigin, runBuild, runPropose, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { sectionText } from '../../edit/support.mjs';
import { LOADER, OWNERS_SPELLINGS, SKILL, namedKitEnvironment, statusOf } from '../../setup/kit-check/named-kit.mjs';
import { MARKER_PREFIX, markModules, swap } from '../../setup/kit-check/support.mjs';
import { setupEnvironment } from '../../setup/support.mjs';

const LIST = join(CLONE, 'setup', 'kit-check', 'settings', 'list.mjs');

export const OWNERS_KIT = OWNERS_SPELLINGS[1];
export const TEAM = 'docs/workflow/team.md';
export const CONFIG = 'autopilot.config.json';
export const RECORD = '.claude/autopilot-team.lock.json';
export const CHOSEN = 'The settings the owner chose';

/** The pull request's line on a command the project's own configuration leaves open. */
export const STILL_OPEN = "- `gh api`, the one command that can do anything on GitHub, is still open to the sessions of the autopilot: the project's own `autopilot.config.json`, which the creator leaves as it is, opens it. To close it, take the field `liftedBans` out of that file; it closes once that change is merged and fetched.";

/** Every setting the creator asks about, in the order its answers list them. */
export const ASKED = ['tasks.atOnce', 'liftedBans', 'checks.runOn', 'checks.localLimitMinutes'];

const STEP = /^ {2}'tasks-at-once': .*\r?\n/m;

/** By setting, the texts cut from the loader and from skill.mjs of a kit that has no such setting. */
const CUTS = {
  'tasks.atOnce': (path, text) => (path === SKILL ? swap(text, STEP, '') : swap(text, "'tasks', ", '')),
  liftedBans: (path, text) => (path === SKILL ? text : swap(text, "'liftedBans', ", '')),
  'checks.runOn': (path, text) => (path === SKILL ? text : swap(text, "'runOn', ", '')),
  'checks.localLimitMinutes': (path, text) => (path === SKILL ? text : swap(text, ", 'localLimitMinutes'", '')),
};

const cutText = (settings, path, text) => settings.reduce((cut, name) => CUTS[name](path, cut), text);

/** The change of a fake kit's tree that takes `settings` out of it and has every module of it write `marker` when it runs. */
export const without = (settings, marker) => (tree) => {
  for (const path of [LOADER, SKILL]) tree.edit(path, (text) => cutText(settings, path, text));
  if (marker !== undefined) markModules(tree, 'kit/scripts/', marker);
};

/** Commits an installed kit without `settings` into `repo`: its lock at v12 of the default kit and the two files, which write `marker` when they run. */
export function installWithout(repo, settings, marker) {
  const files = { 'autopilot-kit.lock.json': `${JSON.stringify({ source: OWNERS_KIT, tag: 'v12', files: {} }, null, 2)}\n` };
  for (const path of [LOADER, SKILL]) {
    const inProject = path.slice('kit/'.length);
    files[inProject] = `${MARKER_PREFIX(marker)}\n${cutText(settings, path, readFileSync(join(KIT, inProject), 'utf8').replace(/^#!.*\r?\n/, ''))}`;
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-f', '--', ...Object.keys(files)], repo);
  git(['commit', '-q', '-m', 'Install the kit at v12'], repo);
}

/** Runs the build of `spec` with the owner's kit sent to the bare URL `standIn`, or to the one that holds only the pinned tag. */
export function buildWith(spec, repo, standIn = pinnedKitSource().url) {
  const { env, temp } = namedKitEnvironment(process.env, { standIn });
  const { status, stdout, stderr } = runBuild(spec, repo, env);
  return { status, stdout, stderr, left: readdirSync(temp) };
}

/** What the list of the settings answers on the settings for `args` on the project `repo`, the owner's kit sent to `standIn` or to the one that holds only the pinned tag. */
export function listed(repo, args = [], standIn = pinnedKitSource().url) {
  const { env, temp } = namedKitEnvironment(process.env, { standIn });
  const run = spawnSync(process.execPath, [LIST, '--target', repo, ...args], { cwd: CLONE, env, encoding: 'utf8', windowsHide: true });
  assert.deepEqual(readdirSync(temp), []);
  assert.deepEqual(run.stdout.split('\n').slice(1), [''], run.stdout + run.stderr);
  const { clouds, ...answer } = JSON.parse(run.stdout);
  return { status: run.status, ...answer };
}

/** Asserts that `spec` stops the build of the project `repo` with the one line `line` and that nothing is written. */
export function assertStopped(spec, line, { repo = projectWithOrigin().repo, standIn } = {}) {
  const before = { status: statusOf(repo), branches: git(['branch', '--list'], repo), creator: filesUnder(commonDir(repo), ['objects', 'logs']) };

  const run = buildWith(spec, repo, standIn);

  assert.deepEqual({ status: run.status, stdout: run.stdout, stderr: run.stderr, left: run.left }, { status: 1, stdout: '', stderr: `${line}\n`, left: [] });
  assert.deepEqual({ status: statusOf(repo), branches: git(['branch', '--list'], repo), creator: filesUnder(commonDir(repo), ['objects', 'logs']) }, before);
}

/** The go-cli spec with `fields` over its own. */
export const specWith = (fields = {}) => ({ ...specOf('go-cli'), ...fields });

/** Every file the build of `spec` writes into a new project, by its path, and the pull request the propose step opens. */
export function proposedTeam(spec, project = projectWithOrigin()) {
  const { repo } = project;
  const built = buildWith(spec, repo);
  assert.equal(built.status, 0, built.stderr);
  const texts = new Map(JSON.parse(built.stdout).written.map((path) => [path, readFileSync(join(repo, path), 'utf8')]));
  const record = JSON.parse(readFileSync(join(repo, RECORD), 'utf8'));
  const fake = setupEnvironment();
  const proposed = runPropose(repo, fake.env);
  assert.equal(proposed.status, 0, proposed.stderr);
  return { repo, texts, record, body: fake.model().pulls[0].body };
}

/** A project whose main holds a configuration of its own, the one `team` was given with `changes`. */
export function projectWithConfig(team, changes) {
  const project = projectWithOrigin();
  writeFileSync(join(project.repo, CONFIG), `${JSON.stringify({ ...JSON.parse(team.texts.get(CONFIG)), ...changes }, null, 2)}\n`);
  git(['add', '--', CONFIG], project.repo);
  git(['commit', '-q', '-m', 'Configure the autopilot'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  return project;
}

/** The lines of the pull request `body` on the settings the owner chose, without their heading. */
export const chosenIn = (body) => sectionText(body, CHOSEN).split('\n').filter(Boolean).slice(1);

export const ranMarker = (marker) => existsSync(marker);
