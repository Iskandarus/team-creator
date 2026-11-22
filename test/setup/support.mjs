// A project whose team the build made and the owner merged, the kit sources it installs from, and the setup run as a child process with a stand-in gh.

import { KIT, TEMP, commonDir, ghCalls, git, projectWithOrigin, runBuild, runPropose, specOf, tempFolder } from '../support.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { childEnvironment } from '../../.kit/kit/scripts/autopilot/test/support/cli-shim.mjs';

export { TEMP, ghCalls, git, specOf };

const SETUP = fileURLToPath(new URL('../../setup/setup.mjs', import.meta.url));
const REGISTER = fileURLToPath(new URL('../../setup/register/register.mjs', import.meta.url));
const FAKE_GH = readFileSync(new URL('./fake-gh.mjs', import.meta.url), 'utf8');
const KIT_ROOT = join(KIT, '..');
const KIT_SOURCE_FILES = ['kit', 'autopilot-kit.json'];
const OLD_LOADER = `export class ConfigError extends Error {}
export const validConfig = () => { throw new ConfigError("roles.core.model is not a field"); };
`;
const commitIdentity = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false'];
let kitWork;

function kitWorkRepo() {
  if (kitWork) return kitWork;
  kitWork = join(tempFolder('kit-work-'), 'work');
  mkdirSync(kitWork);
  for (const name of KIT_SOURCE_FILES) cpSync(join(KIT_ROOT, name), join(kitWork, name), { recursive: true });
  git(['init', '-q', '-b', 'main'], kitWork);
  git(['add', '-A'], kitWork);
  execFileSync('git', [...commitIdentity, 'commit', '-q', '-m', 'kit'], { cwd: kitWork });
  return kitWork;
}

function bareSource(work, tag) {
  const bare = join(tempFolder('kit-source-'), 'kit.git');
  execFileSync('git', ['clone', '-q', '--bare', '--no-local', '--no-tags', pathToFileURL(work).href, bare]);
  git(['tag', tag, 'HEAD'], bare);
  return { bare, url: pathToFileURL(bare).href };
}

/** A bare repository of the pinned kit tag's files whose only tag is `tag`, and its file URL. */
export const releaseSource = (tag) => bareSource(kitWorkRepo(), tag);

/** The same, whose configuration loader refuses every configuration the way the first kit tag refuses a role with a model. */
export function oldKitSource(tag) {
  const work = join(tempFolder('old-kit-work-'), 'work');
  cpSync(kitWorkRepo(), work, { recursive: true });
  writeFileSync(join(work, 'kit', 'scripts', 'autopilot', 'config', 'load.mjs'), OLD_LOADER);
  git(['add', '-A'], work);
  execFileSync('git', [...commitIdentity, 'commit', '-q', '-m', 'old loader'], { cwd: work });
  return bareSource(work, tag);
}

/** The project after the build, the propose step and the owner's merge of the team into main. */
export function mergedProject(spec) {
  const project = projectWithOrigin();
  const { repo } = project;
  const built = runBuild(spec, repo);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stderr}`);
  const proposed = runPropose(repo, project.env);
  if (proposed.status !== 0) throw new Error(`the propose step failed: ${proposed.stderr}`);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  return { ...project, main: git(['rev-parse', 'main'], repo) };
}

/** The environment of a setup run: the stand-in gh on PATH with its log and model, and `extra` beside them. */
export function setupEnvironment(model = {}, extra = {}) {
  const folder = tempFolder('setup-gh-');
  const log = join(folder, 'gh.log');
  const state = join(folder, 'gh-model.json');
  writeFileSync(state, JSON.stringify(model));
  const { env } = childEnvironment({ FAKE_GH_LOG: log, FAKE_GH_STATE: state, ...extra }, { config: null, fakeGh: FAKE_GH });
  return { env, log, model: () => JSON.parse(readFileSync(state, 'utf8')), state };
}

export const writeModel = (fake, model) => writeFileSync(fake.state, JSON.stringify(model));

/** Each card of board 7 in the stand-in's model as its issue number and the name of its Status. */
export function statusesOnBoard(model) {
  const board = model.projects[7];
  const status = board.fields.find((field) => field.name === 'Status');
  return board.items.map((item) => [item.number, status.options.find((option) => option.id === item.values[status.id])?.name]);
}

/** Runs a step of the setup without blocking the test process, so a stand-in service in it can answer. */
function runStep(script, repo, env, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, '--target', repo, ...args], { cwd: repo, env, windowsHide: true });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

export const runSetup = (repo, env, args = []) => runStep(SETUP, repo, env, args);

export const runRegister = (repo, env) => runStep(REGISTER, repo, env, []);

export const setupRecord = (repo) => {
  const file = join(commonDir(repo), 'autopilot', 'creator', 'setup-result.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
};

export const lines = (text) => text.split(/\r?\n/).filter(Boolean);

export const runNode = (args, cwd) => {
  try {
    return { status: 0, stdout: execFileSync(process.execPath, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }), stderr: '' };
  } catch (error) {
    return { status: error.status, stdout: String(error.stdout ?? ''), stderr: String(error.stderr ?? '') };
  }
};
