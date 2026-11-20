// A project's product without its team: the files of one commit in a new repository with one commit, no remote and no autopilot state, made outside the home folder.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';

export const KIT_LOCK = 'autopilot-kit.lock.json';

/** The team paths AC1 removes besides the ones the kit lock lists; a path ending in `/` is a folder. */
export const TEAM_PATHS = ['.claude/', 'CLAUDE.md', 'AGENTS.md', '.mcp.json', 'autopilot.config.json', KIT_LOCK, 'scripts/autopilot/', 'scripts/team-plugin/', 'plugins/', 'docs/workflow/', 'docs/ops/service.md', 'docs/ops/add-project.md', '.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/'];

const COPY_IDENTITY = [['user.name', 'Rebuild Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']];

const sameCase = (path) => (process.platform === 'win32' ? path.toLowerCase() : path);

/** Whether `path` is the home folder or lies inside it. */
export function insideHome(path, home = homedir()) {
  const from = sameCase(resolve(home));
  const to = sameCase(resolve(path));
  const way = relative(from, to);
  return way === '' || (!way.startsWith('..') && !way.startsWith(sep) && !/^[a-z]:/i.test(way));
}

function gitOf(source) {
  try {
    return execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-dir'], { cwd: source, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error(`the source is not a git repository: ${source}`);
  }
}

function lockedPaths(repo) {
  const lock = join(repo, KIT_LOCK);
  if (!existsSync(lock)) return [];
  return Object.keys(JSON.parse(readFileSync(lock, 'utf8')).files ?? {});
}

function pruneEmpty(folder) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (name !== '.git' && statSync(path).isDirectory()) pruneEmpty(path);
  }
  if (readdirSync(folder).length === 0) rmdirSync(folder);
}

/** Every path of `repo` the bare copy leaves out: the kit lock's paths first, then the team paths. */
export function removeTeam(repo) {
  const removed = [];
  for (const path of [...lockedPaths(repo), ...TEAM_PATHS]) {
    const full = join(repo, path);
    if (!existsSync(full)) continue;
    rmSync(full, { recursive: true, force: true });
    removed.push(path);
  }
  for (const name of readdirSync(repo)) {
    const path = join(repo, name);
    if (name !== '.git' && statSync(path).isDirectory()) pruneEmpty(path);
  }
  return removed;
}

function checkOut(gitDir, commit, repo, scratch) {
  const env = { ...process.env, GIT_INDEX_FILE: join(scratch, 'index') };
  const run = (args) => execFileSync('git', ['-c', 'core.autocrlf=false', `--git-dir=${gitDir}`, `--work-tree=${repo}`, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  run(['read-tree', commit]);
  run(['checkout-index', '-a', '-f']);
}

/** Copies the product of `source` at `commit` into `<root>/<random>/<name>` as a new repository and answers its path and the commit it came from. */
export function bareCopy({ source, commit = 'HEAD', root, name = basename(resolve(source)), home = homedir() }) {
  if (insideHome(root, home)) throw new Error(`the run must live outside the home folder: ${root}`);
  const gitDir = gitOf(source);
  const sha = execFileSync('git', ['rev-parse', '--verify', `${commit}^{commit}`], { cwd: source, encoding: 'utf8' }).trim();
  mkdirSync(root, { recursive: true });
  const folder = mkdtempSync(join(root, 'run-'));
  const repo = join(folder, name);
  const scratch = join(folder, 'index');
  mkdirSync(repo);
  mkdirSync(scratch);
  checkOut(gitDir, sha, repo, scratch);
  rmSync(scratch, { recursive: true, force: true });
  const removed = removeTeam(repo);
  const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git(['init', '-q', '-b', 'main']);
  for (const [key, value] of COPY_IDENTITY) git(['config', key, value]);
  git(['add', '-A']);
  git(['commit', '-q', '-m', `Start from the product at ${sha.slice(0, 8)}`]);
  return { folder, repo, commit: sha, removed };
}
