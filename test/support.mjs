// Temp repositories, the build and the propose steps run as child processes, and the scans the creator's tests share.

import { TEMP } from '../.kit/kit/scripts/autopilot/test/support/temp.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { childEnvironment } from '../.kit/kit/scripts/autopilot/test/support/cli-shim.mjs';
import { validConfig } from '../.kit/kit/scripts/autopilot/config/load.mjs';
import { BOARD_TO_COME, withBoard } from '../build/render/config.mjs';

export { TEMP };

export const CLONE = fileURLToPath(new URL('../', import.meta.url));
export const KIT = join(CLONE, '.kit', 'kit');
const BUILD = join(CLONE, 'build', 'build.mjs');
const PROPOSE = join(CLONE, 'build', 'propose.mjs');

export const BANNED = ['flutter', 'dart', '.arb', 'emulator', 'adb', 'device-android', 'device-windows', 'pen.dev', 'supabase', 'postgrest', 'rls', 'tdlib', 'tg-resource-manager', 'tgrm', 'dart_defines', 'app/', 'office/'];

/** The configuration the build wrote into `repo`, read by the kit's loader with the board number the setup gives it later. */
export const builtConfig = (repo) => validConfig(withBoard(JSON.parse(readFileSync(join(repo, 'autopilot.config.json'), 'utf8')), BOARD_TO_COME));

export const specOf = (name) => JSON.parse(readFileSync(join(CLONE, 'specs', `${name}.json`), 'utf8'));

export const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();

const made = [];

export function tempFolder(prefix) {
  const folder = mkdtempSync(join(TEMP, prefix));
  made.push(folder);
  return folder;
}

export function removeTempFolders() {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
}

export function emptyRepo() {
  const repo = join(tempFolder('repo-'), 'project');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  git(['config', 'user.name', 'Test Owner'], repo);
  git(['config', 'user.email', 'owner@example.com'], repo);
  git(['config', 'core.autocrlf', 'false'], repo);
  git(['commit', '-q', '--allow-empty', '-m', 'Start the project'], repo);
  return repo;
}

export const MAIN_GO = 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("tidy")\n}\n';
export const README = '# csvtidy\n\nCleans CSV files.\n';
export const IGNORES_STATE = '.autopilot/\n';

/** A project with a Go file, a README, a committed `gitignore` when given, and a bare origin, and the environment of a fake gh that logs its calls. */
export function projectWithOrigin({ gitignore } = {}) {
  const folder = tempFolder('propose-');
  const repo = join(folder, 'project');
  const origin = join(folder, 'origin.git');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  for (const [key, value] of [['user.name', 'Test Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  mkdirSync(join(repo, 'src'));
  writeFileSync(join(repo, 'src', 'main.go'), MAIN_GO);
  writeFileSync(join(repo, 'README.md'), README);
  if (gitignore !== undefined) writeFileSync(join(repo, '.gitignore'), gitignore);
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'Start the tool'], repo);
  git(['remote', 'add', 'origin', origin], repo);
  git(['push', '-q', 'origin', 'main'], repo);
  const log = join(folder, 'gh.log');
  const { env } = childEnvironment({ FAKE_GH_LOG: log }, { config: null });
  return { repo, origin, log, env, main: git(['rev-parse', 'main'], repo) };
}

export const ghCalls = (log) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);

export const branchesOf = (repo) => git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n').sort();

export const commonDir = (repo) => git(['rev-parse', '--path-format=absolute', '--git-common-dir'], repo);

/** Turns the build record into one of an older build, which kept no hashes. */
export function dropRecordHashes(repo) {
  const file = join(commonDir(repo), 'autopilot', 'creator', 'build-result.json');
  const { hashes, ...record } = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return Object.keys(hashes);
}

export function specFile(spec) {
  const file = join(tempFolder('spec-'), 'team-spec.json');
  writeFileSync(file, typeof spec === 'string' ? spec : JSON.stringify(spec));
  return file;
}

const node = (script, args, cwd, env) => spawnSync(process.execPath, [script, ...args], { cwd, env: env ?? process.env, encoding: 'utf8' });

export const PINNED_TAG = JSON.parse(readFileSync(join(CLONE, 'scripts', 'kit', 'kit.json'), 'utf8')).tag;
const KIT_SOURCE_FILES = ['kit', 'autopilot-kit.json'];
const keepLineEndings = ['-c', 'core.autocrlf=false'];

/** A work repository whose one commit holds the source files of the kit in `root`, the pinned `.kit` by default. */
export function kitFilesRepo(root = join(KIT, '..')) {
  const work = join(tempFolder('kit-work-'), 'work');
  mkdirSync(work);
  for (const name of KIT_SOURCE_FILES) cpSync(join(root, name), join(work, name), { recursive: true });
  git(['init', '-q', '-b', 'main'], work);
  git([...keepLineEndings, 'add', '-A'], work);
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...keepLineEndings, 'commit', '-q', '-m', 'kit'], { cwd: work });
  return work;
}

/** A bare clone of the work folder `work` whose only tag is `tag` on its HEAD, and its file URL. */
export function bareSource(work, tag) {
  const bare = join(tempFolder('kit-source-'), 'kit.git');
  execFileSync('git', ['clone', '-q', '--bare', '--no-local', '--no-tags', pathToFileURL(work).href, bare]);
  git(['tag', tag, 'HEAD'], bare);
  return { bare, url: pathToFileURL(bare).href };
}

let pinnedWork;
let pinnedStandIn;

/** The work repository of the pinned kit's files, made once in this process, so every stand-in of the pinned tag holds the same commit. */
export const pinnedKitWork = () => (pinnedWork ??= kitFilesRepo());

/** A bare of the pinned kit's files whose only tag is the pinned one, made once in this process. */
export const pinnedKitSource = () => (pinnedStandIn ??= bareSource(pinnedKitWork(), PINNED_TAG));

const require = createRequire(import.meta.url);

/** `base` with the owner's kit sent to the pinned stand-in by `namedKitEnvironment`, loaded when first asked, after this module: the environment of a build whose test names no kit. */
export const pinnedKitEnvironment = (base = process.env) => require('./setup/kit-check/named-kit.mjs').namedKitEnvironment(base, { standIn: pinnedKitSource().url }).env;

export const runBuild = (spec, repo, env) => node(BUILD, ['--spec', specFile(spec), '--target', repo], repo, env ?? pinnedKitEnvironment());

export const runBuildFrom = (file, repo, env) => node(BUILD, ['--spec', file, '--target', repo], repo, env ?? pinnedKitEnvironment());

export const runPropose = (repo, env, args = []) => node(PROPOSE, ['--target', repo, ...args], repo, env);

export function filesUnder(root, skip = []) {
  const found = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (skip.includes(name)) continue;
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(root, path).split('\\').join('/'));
    }
  };
  walk(root);
  return found.sort();
}

const UNLISTED = ['.git', '.kit', '.scratch', 'node_modules'];

/** The files of the creator's folder: those git lists where it has a .git, every file outside the folders git never holds where it has none. */
export function repoFiles(root) {
  if (existsSync(join(root, '.git'))) return git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root).split('\0').filter(Boolean).sort();
  return filesUnder(root, UNLISTED);
}

/** What the creator's folder holds now, to compare before and after a run: the git status where there is a .git, else the listing with each file's size. */
export const folderState = (root) => (existsSync(join(root, '.git')) ? git(['status', '--porcelain', '--untracked-files=all'], root) : repoFiles(root).map((path) => `${path} ${statSync(join(root, path)).size}`).join('\n'));

/** The commit the creator's own folder is at, or null where it has no .git. */
export const creatorHead = () => (existsSync(join(CLONE, '.git')) ? git(['rev-parse', 'HEAD'], CLONE) : null);

export const bannedIn = (text) => BANNED.filter((word) => text.toLowerCase().includes(word));

/** The paths under docs/ that the kit's skills link to, as paths of the project. */
export function kitSkillDocLinks() {
  const links = new Set();
  for (const file of filesUnder(join(KIT, '.claude', 'skills'))) {
    const text = readFileSync(join(KIT, '.claude', 'skills', file), 'utf8');
    for (const [, target] of text.matchAll(/\]\(([^)#\s]+\.md)(?:#[^)]*)?\)/g)) {
      const path = posix.normalize(posix.join('.claude/skills', posix.dirname(file), target));
      if (path.startsWith('docs/')) links.add(path);
    }
  }
  return [...links].sort();
}

export const agentsIn = (repo) => readdirSync(join(repo, '.claude', 'agents')).map((name) => name.replace(/\.md$/, '')).sort();

export const sectionOf = (text, heading) => {
  const start = text.indexOf(`## ${heading}`);
  if (start === -1) return '';
  const next = text.indexOf('\n## ', start + 3);
  return text.slice(start, next === -1 ? undefined : next);
};

