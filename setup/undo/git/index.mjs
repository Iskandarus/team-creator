// The index of a project as an undo reads it: the entries git tracks, those that differ on disk, and the bytes git itself writes for one.

import { git, gitBytes, tryGit } from '../../../build/git.mjs';
import { contentAt } from '../../install/command/instructions/held.mjs';

const SUBMODULE = '160000 ';

/** Every path git tracks in `root`, with whether it is a submodule. */
export const trackedIn = (root) => new Map(git(['ls-files', '-s', '-z'], root).split('\0').filter(Boolean).map((entry) => [entry.slice(entry.indexOf('\t') + 1), entry.startsWith(SUBMODULE)]));

/** The tracked files of `root` git sees differ from HEAD, each with whether it is only gone from the disk; false where two names read as one. */
export function differingIn(root) {
  const status = tryGit(['status', '--porcelain=v1', '-z', '--untracked-files=no', '--no-renames'], root);
  if (!status.ok) throw new Error(`git status failed: ${status.stderr}`);
  const differing = new Map();
  for (const entry of status.raw.split('\0').filter(Boolean)) {
    const path = entry.slice(3);
    differing.set(path, entry[1] === 'D' && differing.get(path) !== false);
  }
  return differing;
}

/** The paths the commits of HEAD in `root` changed against `base`, which a switch there writes or removes. */
export function changedSince(root, base) {
  const listed = tryGit(['diff', '--name-only', '--no-renames', '-z', base, 'HEAD', '--'], root);
  if (!listed.ok) throw new Error(`git diff failed: ${listed.stderr}`);
  return listed.raw.split('\0').filter(Boolean);
}

const LINK = 'link ';

/** The target of a link as git keeps it, with forward slashes on Windows, where the system reads one with backslashes. */
const asGitKeeps = (target) => (process.platform === 'win32' ? target.replaceAll('\\', '/') : target);

/** Whether git itself sees at `path` of `root` the link its index holds there, with no flag that would hide a change, unchanged on disk: git for Windows sees a junction as a folder, and the entry as gone. */
function linkForGit(root, path) {
  const entries = tryGit(['--literal-pathspecs', 'ls-files', '-v', '-s', '-z', '--', path], root);
  if (!entries.ok) return false;
  const listed = entries.raw.split('\0').filter(Boolean);
  if (listed.length !== 1 || !listed[0].startsWith('H 120000 ') || !listed[0].endsWith(`\t${path}`)) return false;
  const status = tryGit(['--literal-pathspecs', 'status', '--porcelain=v1', '-z', '--untracked-files=no', '--no-renames', '--', path], root);
  return status.ok && status.raw.split('\0').filter(Boolean).every((entry) => entry[1] === ' ');
}

/** Whether what lies at `path` of `root` is byte for byte what git writes there from the index, its line ends and filters applied, or a link to where the index has it lead that git itself sees unchanged. */
export function fromGit(root, path) {
  const written = gitBytes(['cat-file', '--filters', `:0:${path}`], root);
  if (written === null) return false;
  const now = contentAt(root, path);
  if (Buffer.isBuffer(now)) return now.equals(written);
  return typeof now === 'string' && now.startsWith(LINK) && asGitKeeps(now.slice(LINK.length)) === written.toString('utf8') && linkForGit(root, path);
}

/** Makes git tell by their bytes whether the tracked files of `root` it sees differ are changed, where it goes by the size it noted when it wrote one, so that line ends it converts itself are no change; the entries are fed as git listed them, so a name that is not UTF-8 stays whole. Answers whether git did. */
export function comparedAnew(root, gitOk) {
  const differing = differingIn(root);
  if (differing.size === 0) return true;
  const listed = gitBytes(['ls-files', '-s', '-z'], root)?.toString('latin1').split('\0') ?? [];
  const nameOf = (entry) => Buffer.from(entry.slice(entry.indexOf('\t') + 1), 'latin1').toString('utf8');
  const entries = listed.filter((entry) => entry !== '' && differing.has(nameOf(entry)));
  return gitOk(['update-index', '-z', '--index-info'], Buffer.from(entries.map((entry) => `${entry}\0`).join(''), 'latin1'));
}
