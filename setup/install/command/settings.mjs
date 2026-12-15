// The local git settings of a project that no pull request carries, kept before a kit's own installer runs: the configuration as git reads it and info/attributes, which it may not change, and info/exclude and the hooks folders, whose changes stay and are named.

import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { git, gitCommonDir } from '../../../build/git.mjs';
import { HOOKS_PATH, configFiles, keysChanged, localConfig } from './config.mjs';

const inside = (folder, path) => {
  const apart = relative(folder, path);
  return apart === '' || (!apart.startsWith('..') && !isAbsolute(apart));
};

/** The name a local setting at `path` goes by for the owner: from `.git/` in the git folder `common`, else `outside`. */
const shownAs = (common, path, outside) => (inside(common, path) ? `.git/${relative(common, path).split('\\').join('/')}` : outside);

const fileNow = (path) => (existsSync(path) && lstatSync(path).isFile() ? { bytes: readFileSync(path), mode: lstatSync(path).mode & 0o777 } : undefined);

const sameFile = (a, b) => (a === undefined ? b === undefined : b !== undefined && a.bytes.equals(b.bytes) && a.mode === b.mode);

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

/** The hooks folders of `root` outside its own files, whose undo covers those: the one git runs hooks from and the git folder's own. */
function hooksFolders(root, common, placed) {
  const outsideFiles = (path) => !inside(root, path) || relative(root, path).split(/[\\/]/)[0] === '.git';
  return [...new Set([placed('hooks'), join(common, 'hooks')])].filter(outsideFiles).map((path) => ({ name: shownAs(common, path, 'core.hooksPath'), path, single: false, before: treeUnder(path) }));
}

/** The local settings of `root` before a kit's installer runs: `files`, each as `{name, path, single, before, kind}`, of the kind `named` for those whose changes stay, `attributes` or `config`, and `config`, the configuration as git reads it. */
export function keepSettings(root) {
  const common = gitCommonDir(root);
  const placed = (name) => resolve(root, git(['rev-parse', '--git-path', name], root));
  const single = (path, kind) => ({ name: shownAs(common, path, path), path, single: true, before: fileNow(path), kind });
  const config = localConfig(root);
  return {
    config,
    files: [single(placed('info/exclude'), 'named'), ...hooksFolders(root, common, placed).map((folder) => ({ ...folder, kind: 'named' })), single(placed('info/attributes'), 'attributes'), ...configFiles(root, config).map((path) => single(path, 'config'))],
  };
}

/** The names of the files `files` holds that differ now, a folder by each file in it. */
function filesChanged(files) {
  const changed = [];
  for (const { name, path, single, before } of files) {
    if (single) {
      if (!sameFile(before, fileNow(path))) changed.push(name);
      continue;
    }
    const now = treeUnder(path).files;
    for (const file of new Set([...before.files.keys(), ...now.keys()])) if (!sameFile(before.files.get(file), now.get(file))) changed.push(`${name}/${file}`);
  }
  return changed;
}

/** What a kit's installer changed in the local settings of `root` that `kept` holds: `barred`, the keys of the configuration but core.hooksPath and info/attributes, which stop the setup, and `named`, the hooks, info/exclude and core.hooksPath, which stay. */
export function settingsChanged(root, { config, files }) {
  const ofKind = (kind) => files.filter((file) => file.kind === kind);
  const now = localConfig(root);
  const keys = now === null || config === null ? null : keysChanged(config, now);
  const unread = keys === null ? [filesChanged(ofKind('config')).join(', ') || 'the local git configuration'] : [];
  return {
    barred: [...(keys ?? []).filter((key) => key !== HOOKS_PATH), ...unread, ...filesChanged(ofKind('attributes'))],
    named: [...filesChanged(ofKind('named')), ...(keys?.includes(HOOKS_PATH) ? ['core.hooksPath'] : [])].sort(),
  };
}

/** Writes the file `kept` holds at `path` beside it first and renames it over `path`, so a stop half way leaves the file as it was. */
function writeKept(path, { bytes, mode }) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.creator-${process.pid}`;
  try {
    writeFileSync(temp, bytes);
    chmodSync(temp, mode);
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

/** Puts the local settings back as `kept` holds them, byte for byte; answers the steps that failed. */
export function settingsBack({ files }) {
  const failed = [];
  const step = (what, work) => {
    try {
      work();
    } catch {
      failed.push(what);
    }
  };
  for (const { name, path, single, before } of files) {
    if (single) {
      if (!sameFile(before, fileNow(path))) step(`put back ${name}`, () => (before === undefined ? rmSync(path, { force: true }) : writeKept(path, before)));
      continue;
    }
    const now = treeUnder(path);
    for (const file of now.files.keys()) if (!before.files.has(file)) step(`remove ${name}/${file}`, () => rmSync(join(path, file), { force: true }));
    for (const [file, kept] of before.files) if (!sameFile(kept, now.files.get(file))) step(`put back ${name}/${file}`, () => writeKept(join(path, file), kept));
    for (const folder of [...now.folders].filter((one) => !before.folders.has(one)).sort().reverse()) step(`remove ${name}/${folder}`, () => rmdirSync(join(path, folder)));
  }
  return failed;
}
