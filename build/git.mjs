// Runs git and gh for the build and the propose steps; gh goes through the shell on Windows so a .cmd launcher resolves.

import { spawnSync } from 'node:child_process';

const onWindows = process.platform === 'win32';
const SAFE = /^[\w./:=@,+-]+$/;

const shellArg = (arg) => {
  if (SAFE.test(arg)) return arg;
  if (/["%^&|<>\r\n]/.test(arg)) throw new Error('an argument for the shell holds a character it cannot pass');
  return `"${arg}"`;
};

function spawn(command, args, cwd, { shell = false, env = process.env, input } = {}) {
  const result = spawnSync(command, shell ? args.map(shellArg) : args, { cwd, env, input, encoding: 'utf8', shell, windowsHide: true, maxBuffer: 1 << 26 });
  return { ok: !result.error && result.status === 0, status: result.status, raw: result.stdout ?? '', stdout: (result.stdout ?? '').trim(), stderr: (result.stderr ?? result.error?.message ?? '').trim() };
}

export const tryGit = (args, cwd, input) => spawn('git', args, cwd, { input });

export function git(args, cwd) {
  const result = tryGit(args, cwd);
  if (!result.ok) throw new Error(`git ${args[0]} failed: ${result.stderr.split('\n').slice(-3).join(' ')}`);
  return result.stdout;
}

/** The bytes git prints for `args`, or null when it fails. */
export function gitBytes(args, cwd) {
  const result = spawnSync('git', args, { cwd, windowsHide: true, maxBuffer: 1 << 26 });
  return !result.error && result.status === 0 ? result.stdout : null;
}

const IN_C_LOCALE = { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !['LANGUAGE', 'LC_ALL'].includes(key.toUpperCase()))), LC_ALL: 'C' };
const NO_COMMIT = /^fatal: invalid object name 'HEAD'\.?$/i;
const NOT_IN_HEAD = /^fatal: path '.*' (does not exist|exists on disk, but not) in 'HEAD'\.?$/i;
const NO_TREE = /^fatal: not a valid object name:? '?HEAD'?\.?$/i;

const rawGit = (args, cwd) => spawnSync('git', args, { cwd, env: IN_C_LOCALE, windowsHide: true, maxBuffer: 1 << 26 });

const lastLine = (result) => (result.error?.message ?? result.stderr.toString('utf8')).split(/\r?\n/).filter((line) => line.trim() !== '').at(-1) ?? `exit ${result.status}`;

const lists = (listed, path) => listed.stdout.toString('utf8').split('\0').some((entry) => entry.slice(entry.indexOf('\t') + 1) === path);

const MISSING_REF = 2;

const failed = (result) => Boolean(result.error) || result.status !== 0;

/** Throws unless HEAD names a branch git holds no ref of. */
function assertUnbornBranch(root, line, command = 'show') {
  const stop = (hint) => new Error(`git ${command} failed: ${line}; ${hint}`);
  const named = rawGit(['symbolic-ref', '-q', 'HEAD'], root);
  if (failed(named)) throw stop(`git symbolic-ref failed: ${lastLine(named)}`);
  const ref = named.stdout.toString('utf8').trim();
  const found = rawGit(['show-ref', '--exists', ref], root);
  if (found.error || found.status !== MISSING_REF) throw stop(found.status === 0 ? `git show-ref found ${ref}` : `git show-ref failed: ${lastLine(found)}`);
  const listed = rawGit(['for-each-ref', '--format=%(refname)'], root);
  if (failed(listed)) throw stop(`git for-each-ref failed: ${lastLine(listed)}`);
  if (listed.stderr.toString('utf8').trim() !== '') throw stop(`git for-each-ref warned: ${lastLine(listed)}`);
  if (listed.stdout.toString('utf8').split(/\r?\n/).includes(ref)) throw stop(`git for-each-ref lists ${ref}`);
}

/** The bytes of `path` in the commit HEAD points at, or null when there is no commit or it holds no such path; any other failure of git throws. */
export function headBytes(root, path) {
  const shown = rawGit(['show', `HEAD:${path}`], root);
  if (!shown.error && shown.status === 0) return shown.stdout;
  const line = lastLine(shown);
  if (NO_COMMIT.test(line)) {
    assertUnbornBranch(root, line);
    return null;
  }
  if (NOT_IN_HEAD.test(line)) {
    const listed = rawGit(['ls-tree', '-z', 'HEAD', '--', path], root);
    if (listed.error || listed.status !== 0) throw new Error(`git show failed: ${line}; git ls-tree failed: ${lastLine(listed)}`);
    if (!lists(listed, path)) return null;
  }
  throw new Error(`git show failed: ${line}`);
}

/** The paths of the commit HEAD points at, none when there is no commit; any other failure of git throws. */
export function headPaths(root) {
  const listed = rawGit(['ls-tree', '-r', '--name-only', '-z', 'HEAD'], root);
  if (!failed(listed)) return listed.stdout.toString('utf8').split('\0').filter(Boolean);
  const line = lastLine(listed);
  if (!NO_TREE.test(line)) throw new Error(`git ls-tree failed: ${line}`);
  assertUnbornBranch(root, line, 'ls-tree');
  return [];
}

export const gh = (args, cwd) => spawn('gh', args, cwd, { shell: onWindows });

export const repositoryRoot = (folder) => {
  const result = tryGit(['rev-parse', '--show-toplevel'], folder);
  return result.ok ? result.stdout : null;
};

export const gitCommonDir = (root) => git(['rev-parse', '--path-format=absolute', '--git-common-dir'], root);

export const trackedFiles = (root) => git(['ls-files', '-z'], root).split('\0').filter(Boolean);

/** The entries `git status` lists, each with its path and whether git tracks it. */
export function changedPaths(root) {
  const status = tryGit(['status', '--porcelain=v1', '-z', '--untracked-files=all'], root);
  if (!status.ok) throw new Error('git status failed');
  const changed = [];
  const entries = status.raw.split('\0').filter(Boolean);
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    changed.push({ path: entry.slice(3), untracked: entry.startsWith('??') });
    if (entry[0] === 'R' || entry[0] === 'C') index += 1;
  }
  return changed;
}

/** The paths of the list that git ignores, so a commit would leave them out. */
export function ignoredPaths(root, paths) {
  if (paths.length === 0) return [];
  const result = tryGit(['check-ignore', '-z', '--stdin'], root, paths.join('\0'));
  if (result.status === 1) return [];
  if (result.status !== 0) throw new Error(`git check-ignore failed: ${result.stderr}`);
  return result.raw.split('\0').filter(Boolean);
}

/** The files of the list that git ignores and does not track, with glob characters in a name read literally. */
export function ignoredNames(root, paths) {
  if (paths.length === 0) return [];
  const result = tryGit(['check-ignore', '--no-index', '-z', '--stdin'], root, paths.join('\0'));
  if (result.status === 1) return [];
  if (result.status !== 0) throw new Error(`git check-ignore failed: ${result.stderr}`);
  const tracked = new Set(trackedFiles(root));
  return result.raw.split('\0').filter((path) => path !== '' && !tracked.has(path));
}
