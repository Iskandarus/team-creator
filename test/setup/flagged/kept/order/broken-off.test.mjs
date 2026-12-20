import { removeTempFolders } from '../../../../support.mjs';
import { STOPPED, stoppedAfter } from './support.mjs';
import { BROKE, MINE, PUT_BACK, SAVED, assertStopped, failingWith, foundIn, keptIn, noFound, ownedProject, textsIn, withoutListing } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { GO, installing, repoHolding, textAt } from '../../../command-kit/instructions/support.mjs';
import { ENV_LOCAL, ENV_TEXT, RUN } from '../../../command-kit/support.mjs';
import { blockingUndo } from '../../../named-kit/support.mjs';
import { runSetup } from '../../../support.mjs';
import { NOTES, REMOVED, branchesOf, headOf } from '../../support.mjs';

after(removeTempFolders);

const UNLISTED = '; the setup could not list the files of docs';

const FROM = [
  ['at the undo', 3],
  ['from the end of the installer on', 2],
];

for (const [name, from] of FROM) {
  test(`TC-flagged-bytes-copy-12 an undo that cannot list a folder of the project names that step, takes the others and names each folder that stays: ${name}`, async () => {
    const { repo } = ownedProject();
    const before = [branchesOf(repo), textAt(repo, 'README.md')];
    const fake = withoutListing(failingWith({ 'README.md': SAVED, [ENV_LOCAL]: SAVED }), 'docs', from);

    const run = await runSetup(repo, blockingUndo(fake.env, ENV_LOCAL), GO);

    const [kept, ...others] = keptIn(repo);
    const found = foundIn(repo);
    assert.deepEqual(others, []);
    assertStopped(run, `${BROKE}${UNLISTED}; the setup could not put back ${ENV_LOCAL}; the setup kept the copy of ${ENV_LOCAL} in ${kept}, and the owner puts it back from there before a second run`, PUT_BACK('README.md', found));
    assert.deepEqual([textsIn(kept), textsIn(found)], [{ [ENV_LOCAL]: ENV_TEXT }, { 'README.md': SAVED }]);
    assert.deepEqual([branchesOf(repo), textAt(repo, 'README.md')], before);
    assert.deepEqual([headOf(repo), textAt(repo, NOTES), existsSync(join(repo, 'bin'))], ['main', MINE, false]);
  });
}

test("a setup that cannot list a folder once the kit's own installer went through stops and is undone", async () => {
  const { repo } = ownedProject();

  const run = await runSetup(repo, withoutListing(installing({}), 'docs', 2).env, GO);

  assertStopped(run, `the kit's installer ${RUN} left docs so that the setup cannot list its files${REMOVED}${UNLISTED}`);
  assert.deepEqual([headOf(repo), existsSync(join(repo, 'bin')), keptIn(repo)], ['main', false, []]);
  noFound(repo);
});

test('an undo one of whose steps breaks off takes the others and names it', async () => {
  const repo = repoHolding(new Map([['a.md', 'a\n']]));

  const stop = await stoppedAfter(repo, (undo) => {
    writeFileSync(join(repo, 'a.md'), MINE);
    undo.gitBack = () => {
      throw new Error('EPERM: the hooks cannot be listed');
    };
  });

  const folder = foundIn(repo);
  assert.deepEqual([stop.message, stop.listed], [`${STOPPED}; the setup could not put back the git folder`, [PUT_BACK('a.md', folder)]]);
  assert.equal(textAt(repo, 'a.md'), 'a\n');
});

test('an undo that breaks off half way names that and every folder that stays', async () => {
  const repo = repoHolding(new Map([['a.md', 'a\n']]));

  const stop = await stoppedAfter(repo, (undo) => {
    writeFileSync(join(repo, 'a.md'), MINE);
    undo.flagsOn = () => {
      throw new Error('no room');
    };
  });

  const folder = foundIn(repo);
  assert.equal(stop.message, 'The setup stopped: a later step failed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not go through the undo to its end: no room');
  assert.deepEqual(stop.listed, [PUT_BACK('a.md', folder)]);
  assert.deepEqual(textsIn(folder), { 'a.md': MINE });
});
