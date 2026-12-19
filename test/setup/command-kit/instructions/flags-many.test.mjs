import { removeTempFolders } from '../../../support.mjs';
import { MANY, flagAll, keptIndex, repoHolding, tagsIn } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { tryGit } from '../../../../build/git.mjs';
import { addedFlagsOff, clearedFlagsOn } from '../../../../setup/install/command/tracked/flags.mjs';

after(removeTempFolders);

/** MANY and three files whose names git or a shell could take otherwise: a space, a leading dash and a name past ASCII. */
const FILES = new Map([...MANY, ['odd/with space.md', 'space\n'], ['odd/-lead.md', 'dash\n'], ['odd/caf\u00e9.md', 'accent\n']]);

const realGit = (repo) => (args, input) => tryGit(args, repo, input).ok;

/** Asserts that every file of `repo`, 2003 of them, has `tag`. */
function assertAllTagged(repo, tag, name) {
  const tags = tagsIn(repo);
  assert.equal(tags.size, 2003, name);
  assert.deepEqual([...new Set(tags.values())], [tag], name);
}

test('TC-index-flags-on-stdin-04 each undo flag step puts back the flags of 2003 files, past what one command line holds on Windows', () => {
  const cleared = repoHolding(FILES);
  const allPlain = keptIndex(cleared);
  flagAll(cleared, '--skip-worktree');
  assertAllTagged(cleared, 'S', 'marked');

  assert.deepEqual(addedFlagsOff(cleared, allPlain, realGit(cleared), []), []);
  assertAllTagged(cleared, 'H', 'cleared');

  const set = repoHolding(FILES);
  flagAll(set, '--skip-worktree');
  flagAll(set, '--assume-unchanged');
  const allBoth = keptIndex(set);
  flagAll(set, '--no-skip-worktree');
  flagAll(set, '--no-assume-unchanged');
  assertAllTagged(set, 'H', 'unmarked');

  assert.deepEqual(clearedFlagsOn(set, allBoth, realGit(set), []), []);
  assertAllTagged(set, 's', 'set');
});
