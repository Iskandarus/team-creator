// Reads a kit's source at a tag or a commit, with the installer's manifest or without one, and runs nothing of it.

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Refusal, git, lines, mustGit, refuse } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { MANIFEST_FILE, classify, readManifest } from '../../.kit/kit/scripts/autopilot/kit/manifest.mjs';
import { readTag } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';

const GIT_FAILED = /^git \S+ failed: /;
const REGULAR_MODES = ['100644', '100755'];

const noSource = (source) => `the source ${source} does not exist or cannot be read`;
const noTag = (tag, source) => `the tag ${tag} cannot be read from ${source}`;
const noCommit = (commit, source) => `the commit ${commit} cannot be read from ${source}`;

function checkListed(source, tag) {
  const ref = tag === undefined ? 'HEAD' : `refs/tags/${tag}`;
  const listed = git(['ls-remote', '--', source, ref]);
  if (!listed.ok) refuse(noSource(source));
  if (tag !== undefined && !lines(listed.stdout).some((line) => line.split('\t')[1] === ref)) refuse(`the tag ${tag} does not exist in ${source}`);
}

function fetchPin(source, { tag, commit }, bare) {
  checkListed(source, tag);
  mustGit(['init', '-q', '--bare', bare]);
  mustGit(['fetch', '-q', '--depth', '1', '--no-tags', '--', source, commit ?? `refs/tags/${tag}`], { cwd: bare });
  const fetched = String(mustGit(['rev-parse', 'FETCH_HEAD^{commit}'], { cwd: bare })).trim();
  if (commit !== undefined && fetched !== commit) refuse(noCommit(commit, source));
  return fetched;
}

function openSource(source, pin, folder) {
  const bare = join(folder, 'source.git');
  const commit = fetchPin(source, pin, bare);
  const entries = lines(mustGit(['ls-tree', '-r', '-z', '--full-tree', commit], { cwd: bare }), '\0').map((line) => {
    const tab = line.indexOf('\t');
    const [mode, type, object] = line.slice(0, tab).split(' ');
    return { mode, type, object, path: line.slice(tab + 1) };
  });
  return { source, pin, commit, entries, bytesOf: ({ object }) => mustGit(['cat-file', 'blob', object], { cwd: bare }) };
}

/** Whether `entry` of a commit is a regular file, neither a symlink nor a submodule. */
export const isRegular = ({ mode, type }) => type === 'blob' && REGULAR_MODES.includes(mode);

const regularFiles = (entries) => new Map(entries.filter(isRegular).map(({ mode, object, path }) => [path, { object, runs: mode === '100755' }]));

/** Reads the bytes of `paths` into `files`, where a path that ends with a slash stands for every file under it. */
function readBytes(files, paths, bytesOf) {
  const named = paths.flatMap((path) => (path.endsWith('/') ? [...files.keys()].filter((file) => file.startsWith(path)) : [path]));
  for (const path of new Set(named)) {
    const file = files.get(path);
    if (file) file.bytes = bytesOf(file);
  }
}

function readSource(source, pin, paths, folder) {
  const { commit, entries, bytesOf } = openSource(source, pin, folder);
  const kit = regularFiles(entries);
  readBytes(kit, paths, bytesOf);
  return { commit, kit, seeds: kit, skipped: entries.filter((entry) => !isRegular(entry)).map(({ path }) => path) };
}

function manifestFiles({ source, pin, entries, bytesOf }) {
  const manifest = entries.find(({ path, type }) => path === MANIFEST_FILE && type === 'blob');
  if (manifest === undefined) refuse(`the ${pin.tag === undefined ? `commit ${pin.commit}` : `tag ${pin.tag}`} of ${source} holds no ${MANIFEST_FILE}`, 'manifest-missing');
  const { kit, seeds } = classify(readManifest(bytesOf(manifest)), entries);
  return { kit: new Map([...kit, ...seeds]), seeds };
}

/** The files of the opened kit `open` (see `withKitAt`) as `{kit, seeds}`, two maps of path to entry with the bytes of `paths`, where a folder stands for every file under it: what its manifest installs for the way `manifest`, else every regular file. */
export function filesOf(open, way, paths) {
  const regular = way === 'manifest' ? undefined : regularFiles(open.entries);
  const files = regular === undefined ? manifestFiles(open) : { kit: regular, seeds: regular };
  readBytes(files.kit, paths, open.bytesOf);
  return files;
}

function readInstalled(source, { tag }, folder) {
  const { commit, kit, seeds } = readTag(source, tag, folder);
  return { commit, kit: new Map([...kit, ...seeds]), seeds };
}

/** Whether `error` came from a git call on a source git had listed, whose pin it then could not read. */
const isPinUnread = (error, folder) => (error instanceof Refusal ? error.code === 'source-unreadable' && readdirSync(folder).length > 0 : GIT_FAILED.test(error.message));

/** What `read` gives for a temp folder removed after it, or `{reason}` when the kit at the `pin` of `source` cannot be read. */
function inFolder(source, pin, read) {
  const folder = mkdtempSync(join(tmpdir(), 'kit-profile-'));
  try {
    return read(folder);
  } catch (error) {
    if (isPinUnread(error, folder)) return { reason: pin.commit === undefined ? noTag(pin.tag, source) : noCommit(pin.commit, source) };
    if (error instanceof Refusal) return { reason: error.causes.join('; ') };
    throw error;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** What `use` gives for the kit at the `pin` of `source`, fetched once and opened as `{source, pin, commit, entries, bytesOf}`: every entry of the commit as `{mode, type, object, path}` and the reader of the bytes of one; or `{reason}` when it cannot be read. */
export const withKitAt = ({ source, pin }, use) => inFolder(source, pin, (folder) => use(openSource(source, pin, folder)));

/** The kit of `profile` at its pin as `{commit, kit, seeds, skipped}` (`skipped`, read without a manifest, the paths that are not regular files), two maps of path to entry, whether it runs when its source holds it, with the bytes of `paths`, where a folder stands for every file under it: what the manifest installs, else every regular file of the source; or `{reason}` when it cannot be read. */
export function readPinned({ source, pin, install }, paths) {
  return inFolder(source, pin, (folder) => (install.way === 'manifest' ? readInstalled(source, pin, folder) : readSource(source, pin, paths, folder)));
}
