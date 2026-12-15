// What a kit's own installer may change in the store of a project's git folder: every ref, HEAD and the index, kept before the run to name and undo what it changed.

import { git, tryGit } from '../../../build/git.mjs';

const lineMap = (text) => new Map(text.split('\n').filter(Boolean).map((line) => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1).trim()]));

/** Every ref of the project at `root` by its name, as its object and the ref it points at for a symbolic one. */
const refsOf = (root) => lineMap(git(['for-each-ref', '--format=%(refname) %(objectname) %(symref)'], root));

/** HEAD of `root`: the branch it names, empty when detached, and its commit, empty before the first. */
const headOf = (root) => `${tryGit(['symbolic-ref', '-q', 'HEAD'], root).stdout} ${tryGit(['rev-parse', '--verify', '-q', 'HEAD'], root).stdout}`;

/** Every entry of the index of `root`, with its mode, object, stage and tag. */
const indexOf = (root) => git(['ls-files', '-s', '-v', '-z'], root);

/** The refs, HEAD and index of `root` as they are before a kit's installer runs. */
export const keepRefs = (root) => ({ refs: refsOf(root), head: headOf(root), index: indexOf(root) });

const COMMITS_OF = ['refs/heads/', 'refs/remotes/'];

/** Whether one of `tips` is a commit no branch, remote-tracking branch or HEAD of `kept` reached. */
function madeCommit(root, kept, tips) {
  if (tips.length === 0) return false;
  const reached = [...kept.refs].filter(([ref, value]) => COMMITS_OF.some((prefix) => ref.startsWith(prefix)) && !value.includes(' ')).map(([, value]) => value);
  const headCommit = kept.head.split(' ')[1];
  const stops = [...new Set([...reached, ...(headCommit ? [headCommit] : [])])].map((object) => `^${object}`);
  const listed = tryGit(['rev-list', '--max-count=1', '--stdin'], root, [...tips, ...stops].join('\n'));
  return !listed.ok || listed.stdout !== '';
}

/** The refs of `root` that differ from `kept`, HEAD first when it moved, as `moved`, and `commit`, whether a branch or HEAD now holds a commit of its own. */
export function refsMoved(root, kept) {
  const now = refsOf(root);
  const head = headOf(root);
  const changed = [...new Set([...kept.refs.keys(), ...now.keys()])].filter((ref) => kept.refs.get(ref) !== now.get(ref)).sort();
  const tips = changed.filter((ref) => ref.startsWith('refs/heads/') && now.has(ref)).map((ref) => now.get(ref).split(' ')[0]);
  const headMoved = head !== kept.head;
  if (headMoved && head.split(' ')[1]) tips.push(head.split(' ')[1]);
  return { moved: [...(headMoved ? ['HEAD'] : []), ...changed], commit: madeCommit(root, kept, tips) };
}

/** Whether the index of `root` differs from the one `kept` holds. */
export const indexChanged = (root, kept) => indexOf(root) !== kept.index;

/** Puts back every ref and HEAD as `kept` holds them, a symbolic ref as a symbolic one; answers the steps that failed. */
export function refsBack(root, kept, gitOk) {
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
