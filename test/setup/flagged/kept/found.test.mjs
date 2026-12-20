import { commonDir, removeTempFolders } from '../../../support.mjs';
import { BROKE, CHANGED, ENV_NEW, FAILING, MINE, PUT_BACK, SAVED, TOOK_AWAY, assertStopped, failingWith, foundIn, keptIn, noFound, ownedProject, ownersState, textsIn } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { GO, installing } from '../../command-kit/instructions/support.mjs';
import { ENV_LOCAL } from '../../command-kit/support.mjs';
import { runSetup } from '../../support.mjs';
import { NOTES } from '../support.mjs';

after(removeTempFolders);

const KITS = ['bin', 'tasks.md', '.claude/skills/kit'];
const noKit = (repo) => assert.deepEqual(KITS.filter((path) => existsSync(join(repo, path))), []);

const WRITTEN = [
  ['(a) an assume-unchanged file', NOTES],
  ['(b) an ignored file', ENV_LOCAL],
  ['(c) a tracked file with no mark', 'README.md'],
];

for (const [name, path] of WRITTEN) {
  test(`TC-flagged-bytes-copy-04 the undo keeps the bytes it found in a file it puts back, in one folder for every run that fails the same way: ${name}`, async () => {
    const { repo } = ownedProject();
    const before = ownersState(repo);

    const runs = [];
    for (let count = 0; count < 2; count += 1) {
      const run = await runSetup(repo, failingWith({ [path]: SAVED }).env, GO);

      const folder = foundIn(repo);
      runs.push(folder);
      assertStopped(run, BROKE, PUT_BACK(path, folder));
      assert.deepEqual(textsIn(folder), { [path]: SAVED });
      assert.deepEqual(ownersState(repo), before);
      assert.deepEqual(keptIn(repo), []);
    }
    assert.equal(runs[0], runs[1]);

    const third = await runSetup(repo, installing({}).env, GO);

    assert.equal(third.status, 0, third.stderr);
    assert.equal(foundIn(repo), runs[0]);
    assert.deepEqual(textsIn(runs[0]), { [path]: SAVED });
  });
}

test('TC-flagged-bytes-copy-04 the undo keeps the bytes it found in a file it puts back: (d) a flagged file an installer that ends well changed', async () => {
  const { repo } = ownedProject();
  const before = ownersState(repo);

  const run = await runSetup(repo, installing({ KIT_INSTALL_EXTRA: { [NOTES]: SAVED } }).env, GO);

  const folder = foundIn(repo);
  assertStopped(run, CHANGED(NOTES), PUT_BACK(NOTES, folder));
  assert.deepEqual(textsIn(folder), { [NOTES]: SAVED });
  assert.deepEqual(ownersState(repo), before);
  assert.deepEqual(keptIn(repo), []);
});

const IDEA = '# Idea\n';

for (const path of ['docs/idea.md', ENV_NEW]) {
  test(`TC-flagged-bytes-copy-07 a file that appeared while the kit's own installer ran and is no file of the kit is kept when the setup is undone: ${path}`, async () => {
    const { repo } = ownedProject();
    const before = ownersState(repo);

    const run = await runSetup(repo, failingWith({ [path]: IDEA }).env, GO);

    const folder = foundIn(repo);
    assertStopped(run, BROKE, TOOK_AWAY(path, folder));
    assert.deepEqual(textsIn(folder), { [path]: IDEA });
    assert.equal(existsSync(join(repo, path)), false);
    noKit(repo);
    assert.deepEqual(ownersState(repo), before);
  });
}

test("TC-flagged-bytes-copy-07 an undo after an installer that wrote files of the kit only keeps none of them and says nothing of them", async () => {
  const { repo } = ownedProject();

  const run = await runSetup(repo, installing(FAILING).env, GO);

  assertStopped(run, BROKE);
  noFound(repo);
  noKit(repo);
});

test('what the undo found in several files lies in one folder, named above the list of the paths of the stop', async () => {
  const { repo } = ownedProject();
  const files = { [NOTES]: SAVED, 'README.md': SAVED, [ENV_LOCAL]: SAVED, 'a/new.md': IDEA, 'b/new.md': IDEA };

  const run = await runSetup(repo, failingWith(files).env, GO);

  const folder = foundIn(repo);
  assertStopped(run, BROKE, PUT_BACK([ENV_LOCAL, 'README.md', NOTES].join(', '), folder), TOOK_AWAY('a/new.md, b/new.md', folder).replace('and is no file of the kit, and keeps it in', 'and are no files of the kit, and keeps them in'));
  assert.deepEqual(textsIn(folder), files);
});

test('a folder of an earlier run the owner changed is left as it is, and the next run keeps what it found in another', async () => {
  const { repo } = ownedProject();
  await runSetup(repo, failingWith({ [NOTES]: SAVED }).env, GO);
  const first = foundIn(repo);
  writeFileSync(join(first, NOTES), MINE);

  const run = await runSetup(repo, failingWith({ [NOTES]: SAVED }).env, GO);

  const others = readdirSync(commonDir(repo)).filter((name) => name.startsWith('creator-found-')).map((name) => join(commonDir(repo), name)).filter((folder) => folder !== first);
  assert.equal(others.length, 1);
  assertStopped(run, BROKE, PUT_BACK(NOTES, others[0]));
  assert.deepEqual([textsIn(first), textsIn(others[0])], [{ [NOTES]: MINE }, { [NOTES]: SAVED }]);
});
