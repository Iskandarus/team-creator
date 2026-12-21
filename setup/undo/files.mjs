// Files and links on disk, whatever their size: compared, named by their bytes, copied as what they are, and listed under a folder.

import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';

const CHUNK = 1 << 20;

/** The stat of `file` itself, undefined for nothing there, also where a folder on the way to it is a file. */
function entryAt(file) {
  try {
    return lstatSync(file, { throwIfNoEntry: false });
  } catch (error) {
    if (error.code === 'ENOTDIR') return undefined;
    throw error;
  }
}

/** What lies at `file`: `file`, `link`, `folder`, `other` for a pipe or a socket, or undefined for nothing. */
export function kindAt(file) {
  const entry = entryAt(file);
  if (entry === undefined) return undefined;
  if (entry.isSymbolicLink()) return 'link';
  if (entry.isFile()) return 'file';
  return entry.isDirectory() ? 'folder' : 'other';
}

/** `hash` with the bytes of `file` added. */
function fed(hash, file) {
  const opened = openSync(file, 'r');
  const chunk = Buffer.allocUnsafe(CHUNK);
  try {
    for (let read = readSync(opened, chunk, 0, CHUNK, null); read > 0; read = readSync(opened, chunk, 0, CHUNK, null)) hash.update(chunk.subarray(0, read));
  } finally {
    closeSync(opened);
  }
  return hash;
}

/** A name of what lies at `file` by its kind and bytes, or by its target for a link. */
export const nameOf = (file) => (kindAt(file) === 'link' ? `link ${readlinkSync(file)}` : `file ${fed(createHash('sha256'), file).digest('hex')}`);

const SHA1_LENGTH = 40;

/** The object id git gives the bytes of `file` in a repository whose ids are as long as `like`. */
export const blobOf = (file, like) => fed(createHash(like.length === SHA1_LENGTH ? 'sha1' : 'sha256').update(`blob ${lstatSync(file).size}\0`), file).digest('hex');

/** Whether `a` and `b` are files with the same bytes or links with the same target; one that cannot be read is not. */
export function sameAt(a, b) {
  try {
    const kind = kindAt(a);
    if ((kind !== 'file' && kind !== 'link') || kind !== kindAt(b)) return false;
    if (kind === 'file' && lstatSync(a).size !== lstatSync(b).size) return false;
    return nameOf(a) === nameOf(b);
  } catch {
    return false;
  }
}

/** Makes `file` a link to `target`, on Windows a junction where the account may make no other link to a folder. */
export function linkTo(target, file) {
  try {
    symlinkSync(target, file);
  } catch (error) {
    if (error.code !== 'EPERM' || process.platform !== 'win32' || !isAbsolute(target)) throw error;
    symlinkSync(target, file, 'junction');
  }
}

/** Runs `write`, which puts a file at `file` where nothing lies, and takes away what a failed one left there. */
export function whole(file, write) {
  mkdirSync(dirname(file), { recursive: true });
  try {
    write();
  } catch (error) {
    rmSync(file, { force: true });
    throw error;
  }
}

/** Copies the file, with its mode, or the link `from` to `to`, where nothing lies. */
export const copyTo = (from, to) => whole(to, () => (kindAt(from) === 'link' ? linkTo(readlinkSync(from), to) : copyFileSync(from, to)));

/** Every file and link under `folder` by its path from it. */
export function filesIn(folder, at = '') {
  return readdirSync(join(folder, at), { withFileTypes: true }).flatMap((entry) => {
    const path = at === '' ? entry.name : `${at}/${entry.name}`;
    return entry.isDirectory() ? filesIn(folder, path) : [path];
  });
}

/** Removes `folder` with all in it; answers whether it went. */
export function dropFolder(folder) {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    return true;
  } catch {
    return false;
  }
}
