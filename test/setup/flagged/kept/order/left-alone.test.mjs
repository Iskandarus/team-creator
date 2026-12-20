import { git, removeTempFolders } from '../../../../support.mjs';
import { STOPPED, locking, saveMarked, stoppedAfter } from './support.mjs';
import { MINE, noFound } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { repoHolding, tagsIn, textAt } from '../../../command-kit/instructions/support.mjs';
import { headOf } from '../../support.mjs';

after(removeTempFolders);

const UNREAD = (paths) => `${STOPPED}; the setup could not read again ${paths}, which this clone marks as unchanged`;

/** A repository with a.md, saved and marked before the setup, and b.md and c.md. */
function markedRepo() {
  const repo = repoHolding(new Map(['a.md', 'b.md', 'c.md'].map((path) => [path, `${path}\n`])));
  saveMarked(repo, 'a.md', MINE);
  return repo;
}

const LOCKED = [
  ['the one marked before', ['a.md'], 'a.md'],
  ['one marked during the run too', ['a.md', 'c.md'], 'a.md, c.md'],
];

for (const [name, locked, named] of LOCKED) {
  test(`TC-flagged-bytes-copy-10 an undo that cannot read a marked file writes over none the owner saved and marked during the run, and names each it could not read: ${name}`, async () => {
    const repo = markedRepo();

    const stop = await locking('readFileSync', repo, (lock) => stoppedAfter(repo, () => {
      for (const path of ['b.md', 'c.md']) saveMarked(repo, path, MINE);
      lock(...locked);
    }));

    assert.deepEqual(['a.md', 'b.md', 'c.md'].map((path) => textAt(repo, path)), [MINE, MINE, MINE]);
    assert.equal(stop.message, UNREAD(named));
    assert.deepEqual([...tagsIn(repo).values()], ['h', 'h', 'h']);
    assert.equal(headOf(repo), 'main');
    noFound(repo);
  });
}

test('an undo that cannot list the marked files at all writes over no tracked file', async () => {
  const repo = markedRepo();

  const stop = await stoppedAfter(repo, (undo) => {
    saveMarked(repo, 'b.md', MINE);
    undo.hold = () => {
      throw new Error('git ls-files failed');
    };
  });

  assert.equal(textAt(repo, 'b.md'), MINE);
  assert.equal(stop.message, `${STOPPED}; the setup could not read again the files this clone marks as unchanged; the setup could not put back the tracked files`);
});

const ELSEWHERE = process.platform === 'linux' ? false : 'only Linux keeps a file name that is not UTF-8 as its bytes';

test('an undo leaves what the owner saved in a tracked file whose name is not UTF-8, and names the file', { skip: ELSEWHERE }, async () => {
  const repo = repoHolding(new Map([['README.md', 'r\n']]));
  const coffee = Buffer.concat([Buffer.from(join(repo, 'caf')), Buffer.from([0xe9])]);
  writeFileSync(coffee, 'Coffee\n');
  git(['add', '-A'], repo);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'Add the coffee'], repo);

  const stop = await stoppedAfter(repo, () => writeFileSync(coffee, MINE));

  assert.equal(stop.message, `${STOPPED}; the setup could not put back caf\uFFFD`);
  assert.equal(readFileSync(coffee, 'utf8'), MINE);
});
