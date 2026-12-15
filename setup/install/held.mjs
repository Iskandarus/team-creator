// Whether a branch or a tag of a kit's own source holds a commit, read from the branches and the tags alone, so a commit only a fork pushed is never fetched.

import { join } from 'node:path';
import { git, lines, mustGit } from '../../.kit/kit/scripts/autopilot/kit/git.mjs';
import { SetupError } from '../state.mjs';

const HELD = 'refs/held/';

/** The line of a kit whose commit no branch and no tag of its source holds. */
export const notHeld = (source, commit) => `the kit at ${commit} of ${source} is on no branch and no tag of its source, and nothing was written`;

/** Fetches the branches and the tags of `source` into a bare repository in `folder`; answers `{bare}` when one of them holds `commit`, else `{unreadable: true}` or `{unheld: true}`. */
export function holdingSource(source, commit, folder) {
  const bare = join(folder, 'source.git');
  mustGit(['init', '-q', '--bare', bare]);
  const fetched = git(['fetch', '-q', '--no-tags', '--', source, `+refs/heads/*:${HELD}heads/*`, `+refs/tags/*:${HELD}tags/*`], { cwd: bare });
  if (!fetched.ok) return { unreadable: true };
  if (!git(['cat-file', '-e', `${commit}^{commit}`], { cwd: bare }).ok) return { unheld: true };
  const holders = lines(mustGit(['for-each-ref', '--contains', commit, '--format=%(refname)', HELD], { cwd: bare }));
  return holders.length === 0 ? { unheld: true } : { bare };
}

/** Answers the bare repository of `holdingSource` when a branch or a tag holds `commit`; else stops before anything is written. */
export function heldSource(source, commit, folder) {
  const held = holdingSource(source, commit, folder);
  if (held.unreadable) throw new SetupError(`the kit at ${commit} of ${source} cannot be read, and nothing was written: the source ${source} does not exist or cannot be read`);
  if (held.unheld) throw new SetupError(notHeld(source, commit));
  return held.bare;
}
