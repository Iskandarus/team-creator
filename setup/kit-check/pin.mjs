// Reads a kit's source at the pin of its profile, a tag or a commit, with the installer's manifest or without one, and runs nothing of it.

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Refusal, git, lines, mustGit, refuse } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { readTag } from '../../.kit/kit/scripts/autopilot/kit/source.mjs';

const GIT_FAILED = /^git \S+ failed: /;
const REGULAR_FILE = /^100(644|755) blob ([0-9a-f]+)$/;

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

function regularFiles(bare, commit, skipped) {
  const files = new Map();
  for (const line of lines(mustGit(['ls-tree', '-r', '-z', '--full-tree', commit], { cwd: bare }), '\0')) {
    const tab = line.indexOf('\t');
    const [, mode, object] = REGULAR_FILE.exec(line.slice(0, tab)) ?? [];
    if (object) files.set(line.slice(tab + 1), { object, runs: mode === '755' });
    else skipped.push(line.slice(tab + 1));
  }
  return files;
}

function readSource(source, pin, paths, folder) {
  const bare = join(folder, 'source.git');
  const commit = fetchPin(source, pin, bare);
  const skipped = [];
  const kit = regularFiles(bare, commit, skipped);
  for (const path of new Set(paths)) {
    const file = kit.get(path);
    if (file) file.bytes = mustGit(['cat-file', 'blob', file.object], { cwd: bare });
  }
  return { commit, kit, seeds: kit, skipped };
}

function readInstalled(source, { tag }, folder) {
  const { commit, kit, seeds } = readTag(source, tag, folder);
  return { commit, kit: new Map([...kit, ...seeds]), seeds };
}

/** Whether `error` came from a git call on a source git had listed, whose pin it then could not read. */
const isPinUnread = (error, folder) => (error instanceof Refusal ? error.code === 'source-unreadable' && readdirSync(folder).length > 0 : GIT_FAILED.test(error.message));

/** The kit of `profile` at its pin as `{commit, kit, seeds, skipped}` (`skipped`, read without a manifest, the paths that are not regular files), two maps of path to entry, whether it runs when its source holds it, with the bytes of `paths`: what the manifest installs, else every regular file of the source; or `{reason}` when it cannot be read. */
export function readPinned({ source, pin, install }, paths) {
  const folder = mkdtempSync(join(tmpdir(), 'kit-profile-'));
  try {
    return install.way === 'manifest' ? readInstalled(source, pin, folder) : readSource(source, pin, paths, folder);
  } catch (error) {
    if (isPinUnread(error, folder)) return { reason: pin.commit === undefined ? noTag(pin.tag, source) : noCommit(pin.commit, source) };
    if (error instanceof Refusal) return { reason: error.causes.join('; ') };
    throw error;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}
