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
  if (!result.ok && result.raw === '') {
    if (result.stderr === '') return [];
    throw new Error(`git check-ignore failed: ${result.stderr}`);
  }
  return result.raw.split('\0').filter(Boolean);
}
