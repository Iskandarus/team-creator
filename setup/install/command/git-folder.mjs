// The git folder of a project as a kit's own installer may change it: every ref and HEAD, and the local settings no pull request carries (the configuration, info/exclude and the hooks folder), kept before the run to name and undo what it changed; and git's own environment that runs no hook and no file system monitor for every later git call of the setup.

import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { git, gitCommonDir, tryGit } from '../../../build/git.mjs';

const BRANCHES = 'refs/heads/';

const lineMap = (text) => new Map(text.split('\n').filter(Boolean).map((line) => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1).trim()]));

/** Every ref of the project at `root` by its name, as its object and the ref it points at for a symbolic one. */
const refsOf = (root) => lineMap(git(['for-each-ref', '--format=%(refname) %(objectname) %(symref)'], root));

/** HEAD of `root`: the branch it names, empty when detached, and its commit, empty before the first. */
const headOf = (root) => `${tryGit(['symbolic-ref', '-q', 'HEAD'], root).stdout} ${tryGit(['rev-parse', '--verify', '-q', 'HEAD'], root).stdout}`;

const inside = (folder, path) => {
  const apart = relative(folder, path);
  return apart === '' || (!apart.startsWith('..') && !isAbsolute(apart));
};

/** The name a local setting at `path` goes by for the owner: from `.git/` in the git folder `common`, else the hooks folder core.hooksPath names. */
const shownAs = (common, path) => (inside(common, path) ? `.git/${relative(common, path).split('\\').join('/')}` : 'core.hooksPath');

/** Every file under `folder` by its path from it, as its bytes and mode, and every folder in it. */
function treeUnder(folder, files = new Map(), folders = new Set(), at = '') {
  if (!existsSync(join(folder, at))) return { files, folders };
  for (const entry of readdirSync(join(folder, at), { withFileTypes: true })) {
    const path = at === '' ? entry.name : `${at}/${entry.name}`;
    if (entry.isDirectory()) {
      folders.add(path);
      treeUnder(folder, files, folders, path);
    } else files.set(path, { bytes: readFileSync(join(folder, path)), mode: lstatSync(join(folder, path)).mode & 0o777 });
  }
  return { files, folders };
}

/** The local settings of the project at `root`, each as `{name, path, single, before}`: the configuration and info/exclude as single files, and the hooks folder unless it lies in the project's own files, which the undo of those files covers. */
function settingsOf(root) {
  const common = gitCommonDir(root);
  const placed = (name) => resolve(root, git(['rev-parse', '--git-path', name], root));
  const single = (name, path = placed(name)) => ({ name: shownAs(common, path), path, single: true, before: fileNow(path) });
  const hooks = placed('hooks');
  const inFiles = inside(root, hooks) && relative(root, hooks).split(/[\\/]/)[0] !== '.git';
  const folder = inFiles ? [] : [{ name: shownAs(common, hooks), path: hooks, single: false, before: treeUnder(hooks) }];
  return [single('config'), single('info/exclude'), ...folder];
}

/** What a kit's installer may change in the git folder of `root`, kept before it runs. */
export const keepGitFolder = (root) => ({ refs: refsOf(root), head: headOf(root), settings: settingsOf(root) });

const sameFile = (a, b) => (a === undefined ? b === undefined : b !== undefined && a.bytes.equals(b.bytes) && a.mode === b.mode);

const fileNow = (path) => (existsSync(path) && lstatSync(path).isFile() ? { bytes: readFileSync(path), mode: lstatSync(path).mode & 0o777 } : undefined);

/** The local settings `kept` names whose files differ now, each by its name for the owner. */
export function settingsChanged({ settings }) {
  const changed = [];
  for (const { name, path, single, before } of settings) {
    if (single) {
      if (!sameFile(before, fileNow(path))) changed.push(name);
      continue;
    }
    const now = treeUnder(path).files;
    for (const file of new Set([...before.files.keys(), ...now.keys()])) if (!sameFile(before.files.get(file), now.get(file))) changed.push(`${name}/${file}`);
  }
  return changed.sort();
}

/** The refs of `root` that differ from `kept`: `branches`, whether a branch or HEAD moved, came or went, and `others`, the other refs that did. */
export function refsMoved(root, kept) {
  const now = refsOf(root);
  const moved = [...new Set([...kept.refs.keys(), ...now.keys()])].filter((ref) => kept.refs.get(ref) !== now.get(ref)).sort();
  return { branches: headOf(root) !== kept.head || moved.some((ref) => ref.startsWith(BRANCHES)), others: moved.filter((ref) => !ref.startsWith(BRANCHES)) };
}

const writeFile = (path, { bytes, mode }) => {
  mkdirSync(dirname(path), { recursive: true });
  rmSync(path, { force: true });
  writeFileSync(path, bytes);
  chmodSync(path, mode);
};

/** Puts the local settings back as `kept` holds them, byte for byte; answers the steps that failed. */
function settingsBack({ settings }) {
  const failed = [];
  const step = (what, work) => {
    try {
      work();
    } catch {
      failed.push(what);
    }
  };
  for (const { name, path, single, before } of settings) {
    if (single) {
      if (!sameFile(before, fileNow(path))) step(`put back ${name}`, () => (before === undefined ? rmSync(path, { force: true }) : writeFile(path, before)));
      continue;
    }
    const now = treeUnder(path);
    for (const file of now.files.keys()) if (!before.files.has(file)) step(`remove ${name}/${file}`, () => rmSync(join(path, file), { force: true }));
    for (const [file, kept] of before.files) if (!sameFile(kept, now.files.get(file))) step(`put back ${name}/${file}`, () => writeFile(join(path, file), kept));
    for (const folder of [...now.folders].filter((one) => !before.folders.has(one)).sort().reverse()) step(`remove ${name}/${folder}`, () => rmdirSync(join(path, folder)));
  }
  return failed;
}

/** Puts back every ref and HEAD as `kept` holds them, a symbolic ref as a symbolic one; answers the steps that failed. */
function refsBack(root, kept, gitOk) {
  let now;
  try {
    now = refsOf(root);
  } catch {
    return ['put back the refs'];
  }
  const failed = [];
  for (const [ref, value] of kept.refs) {
    if (now.get(ref) === value) continue;
    const [object, target] = value.split(' ');
    if (!gitOk(target ? ['symbolic-ref', ref, target] : ['update-ref', '--no-deref', ref, object])) failed.push(`put back ${ref}`);
  }
  for (const ref of now.keys()) if (!kept.refs.has(ref) && !gitOk(['update-ref', '--no-deref', '-d', ref])) failed.push(`delete ${ref}`);
  const [branch, commit] = kept.head.split(' ');
  if (headOf(root) !== kept.head && !gitOk(branch ? ['symbolic-ref', 'HEAD', branch] : ['update-ref', '--no-deref', 'HEAD', commit])) failed.push('put back HEAD');
  return failed;
}

/** Puts the git folder of `root` back as `kept` holds it, the local settings first so the git calls of the refs read the project's own; answers the steps that failed. */
export const gitFolderBack = (root, kept, gitOk) => [...settingsBack(kept), ...refsBack(root, kept, gitOk)];

/** Git's environment for the rest of the setup: `on()` points core.hooksPath at an empty folder and turns core.fsmonitor off for every git call after it, `off()` puts the environment back. */
export function quietGit() {
  let saved;
  let folder;
  const on = () => {
    if (saved !== undefined) return;
    folder = mkdtempSync(join(tmpdir(), 'creator-no-hooks-'));
    const count = Number(process.env.GIT_CONFIG_COUNT) || 0;
    const sent = {
      GIT_CONFIG_COUNT: String(count + 2),
      [`GIT_CONFIG_KEY_${count}`]: 'core.hooksPath',
      [`GIT_CONFIG_VALUE_${count}`]: folder,
      [`GIT_CONFIG_KEY_${count + 1}`]: 'core.fsmonitor',
      [`GIT_CONFIG_VALUE_${count + 1}`]: 'false',
    };
    saved = Object.keys(sent).map((name) => [name, process.env[name]]);
    Object.assign(process.env, sent);
  };
  const off = () => {
    if (saved === undefined) return;
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(folder, { recursive: true, force: true });
    saved = undefined;
  };
  return { on, off };
}
