// The specs of a team on a kit they describe by a profile, and the build, the propose step and the owner's merge run on them with a stand-in gh and git kept off the network.

import { git, pinnedKitSource, projectWithOrigin, runBuild, runPropose, specOf, tempFolder } from '../../support.mjs';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setupEnvironment } from '../../setup/support.mjs';
import { namedKitEnvironment } from '../../setup/kit-check/named-kit.mjs';
import { forkProfile, loopKit, loopProfile, noSuchSource } from '../../setup/kit-profile/support.mjs';

export const NO_COMMIT = 'a'.repeat(40);
export const MERGES = 'The owner merges every pull request, squash only';
const SOURCES = { 'cmd/csvtidy/main.go': 'package main\n', 'internal/clean/clean.go': 'package clean\n' };

/** The loop profile for `kit` with the state folder `.loop/`, `changes` over its fields and `capabilities` over its own. */
export function loopOf(kit, { capabilities = {}, ...changes } = {}) {
  const profile = loopProfile(kit, { state: ['.loop/'], ...changes });
  return { ...profile, capabilities: { ...profile.capabilities, ...capabilities } };
}

/** The loop spec: go-cli with the questions in the chat, no service and no worktrees, on the kit `kit` as a spec names one. */
export function loopSpec(kit) {
  const { service, worktrees, ...spec } = specOf('go-cli');
  return { ...spec, owner: { ...spec.owner, channel: 'chat', merges: MERGES }, kit };
}

/** The loop spec on the loop kit `kit` at its commit A, its profile changed as `loopOf` does. */
export const specOn = (kit, changes) => loopSpec({ source: kit.url, commit: kit.commit, profile: loopOf(kit, changes) });

/** A loop kit that is not there, for a spec refused before anything is fetched. */
export const absentKit = () => ({ url: noSuchSource(), commit: NO_COMMIT });

/** The go-cli spec on the fork `kit` at its tag v3, described by the fork's profile with `capabilities` over its own. */
export function forkSpec(kit, capabilities = {}) {
  const profile = forkProfile(kit);
  return { ...specOf('go-cli'), kit: { source: kit.url, ref: 'v3', profile: { ...profile, capabilities: { ...profile.capabilities, ...capabilities } } } };
}

/** A file of its own that a run of the kit would write, its path and a loop kit whose loop.sh writes it. */
export function markedLoop() {
  const marker = join(tempFolder('described-marker-'), 'marker');
  return { marker, kit: loopKit({ script: `#!/bin/sh\nprintf ran > "${marker.replaceAll('\\', '/')}"\n` }) };
}

/** Puts `files` (path to text) into the project `repo` in one commit on main and pushes it. */
export function commitFiles(repo, files, message) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-f', '--', ...Object.keys(files)], repo);
  git(['commit', '-q', '-m', message], repo);
  git(['push', '-q', 'origin', 'main'], repo);
}

/** A project with an origin and a Go file in cmd/ and one in internal/. */
export function goProject() {
  const project = projectWithOrigin();
  commitFiles(project.repo, SOURCES, 'Add the command');
  return project;
}

/** A step run with the stand-in gh, only file transport, the owner's kit sent to `standIn`, by default the stand-in of its pinned tag, and an own empty TEMP: what it printed, what it left there and what gh was asked. */
function runStep(step, given, repo, standIn = pinnedKitSource().url) {
  const fake = setupEnvironment();
  const { env, temp } = namedKitEnvironment(fake.env, { standIn });
  const { status, stdout, stderr } = step(given, repo, env);
  return { status, stdout, stderr, left: readdirSync(temp), pulls: fake.model().pulls ?? [] };
}

export const buildOn = (repo, spec, standIn) => runStep(runBuild, spec, repo, standIn);

export const proposeOn = (repo) => runStep((_, root, env) => runPropose(root, env), null, repo);

/** The project after the build of `spec`, the propose step and the owner's merge of `branch` into main. */
export function mergedTeam(spec, project = goProject()) {
  const { repo } = project;
  for (const step of [buildOn(repo, spec), proposeOn(repo)]) if (step.status !== 0) throw new Error(`a step failed: ${step.stderr}`);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return { ...project, main: git(['rev-parse', 'main'], repo) };
}

/** The paths that differ between main and `branch`. */
export const changedOn = (repo, branch) => git(['diff', '--name-only', `main...${branch}`], repo).split('\n').sort();

/** The messages of the commits of `branch`, the oldest first. */
export const messagesOn = (repo, branch) => git(['log', '--reverse', '--format=%B%x00', `main..${branch}`], repo).split('\0').map((message) => message.trim()).filter(Boolean);
