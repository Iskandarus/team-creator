import { commonDir, removeTempFolders } from '../../../support.mjs';
import { BROKE, FAILING, MINE, SAVED, assertStopped, failingWith, keptIn, noFound, ownedProject, ownersState, withoutRoom } from './support.mjs';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { GO, installing, textAt } from '../../command-kit/instructions/support.mjs';
import { ENV_LOCAL, ENV_TEXT, shimCalls } from '../../command-kit/support.mjs';
import { blockingUndo } from '../../named-kit/support.mjs';
import { lines, runSetup } from '../../support.mjs';
import { NOTES } from '../support.mjs';

after(removeTempFolders);

/** The copies the installer of `fake` found in the git folder, each as its files with their texts. */
const copiesSeen = (fake) => shimCalls(fake.shimLog).filter(({ name }) => name === 'kit-install-copies').flatMap(({ copies }) => copies);

const ENDS = [
  ['it exits 0', {}, 0],
  ['the installer rewrites the file and fails', { ...FAILING, KIT_INSTALL_EXTRA: { [NOTES]: SAVED } }, 1],
];

for (const [name, extra, status] of ENDS) {
  test(`TC-flagged-bytes-copy-01 the ignored and the flagged files of the project are on disk in one folder of the git folder while the kit's own installer runs, and the folder is gone once the setup has ended: ${name}`, async () => {
    const { repo } = ownedProject();
    const fake = installing({ ...extra, KIT_INSTALL_COPIES: commonDir(repo) });

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, status, run.stderr);
    assert.deepEqual(copiesSeen(fake).map((files) => files.map(([path, text]) => [path, text])), [[[ENV_LOCAL, ENV_TEXT], [NOTES, MINE]]]);
    assert.deepEqual(keptIn(repo), []);
    assert.deepEqual([textAt(repo, NOTES), textAt(repo, ENV_LOCAL)], [MINE, ENV_TEXT]);
  });
}

test("the copy on disk has the mode of each file, and a read-only one of it is removed with the rest", async () => {
  const { repo } = ownedProject();
  for (const path of [NOTES, ENV_LOCAL]) chmodSync(join(repo, path), 0o444);
  const fake = installing({ KIT_INSTALL_COPIES: commonDir(repo) });

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(copiesSeen(fake).map((files) => files.map(([path, , mode]) => [path, mode])), [[[ENV_LOCAL, 0o444], [NOTES, 0o444]]]);
  assert.deepEqual(keptIn(repo), []);
});

const LOCKED = [
  ['(flagged)', NOTES, MINE],
  ['(ignored)', ENV_LOCAL, ENV_TEXT],
];

for (const [name, path, text] of LOCKED) {
  test(`TC-flagged-bytes-copy-02 a stop that could not put a file back keeps its copy and names the file and the folder, and the next run stops until the owner has put the bytes back: ${path} ${name}`, async () => {
    const { repo } = ownedProject();
    const locked = failingWith({ [path]: SAVED });

    const run = await runSetup(repo, blockingUndo(locked.env, path), GO);

    const [folder, ...others] = keptIn(repo);
    assert.deepEqual(others, []);
    assertStopped(run, `${BROKE}; the setup could not put back ${path}; the setup kept the copy of ${path} in ${folder}, and the owner puts it back from there before a second run`);
    assert.equal(readFileSync(join(folder, path), 'utf8'), text);
    assert.equal(textAt(repo, path), SAVED);
    noFound(repo);

    const fake = installing({});
    const second = await runSetup(repo, fake.env, GO);

    assert.equal(second.status, 1, second.stdout);
    assert.equal(lines(second.stderr).at(-1), `A setup stopped before its end left its copy of files of the project that git ignores or this clone marks as unchanged, and the project lacks those files or holds them otherwise: ${path} in ${folder}. Nothing was changed: the owner puts back what is needed from there, removes the folder and runs the setup again.`);
    assert.deepEqual(shimCalls(fake.shimLog), []);
    assert.equal(readFileSync(join(folder, path), 'utf8'), text);

    writeFileSync(join(repo, path), text);
    const third = await runSetup(repo, fake.env, GO);

    assert.equal(third.status, 0, third.stderr);
    assert.equal(existsSync(folder), false);
    assert.deepEqual(keptIn(repo), []);
  });
}

test("a setup that cannot keep the copy of the owner's files never starts the kit's own installer", async () => {
  const { repo } = ownedProject();
  const before = ownersState(repo);
  const fake = withoutRoom(installing({}), 'creator-ignored-');

  const run = await runSetup(repo, fake.env, GO);

  assert.equal(run.status, 1, run.stdout);
  assert.ok(lines(run.stderr).at(-1).startsWith(`the setup could not copy ${ENV_LOCAL} into the project's git folder, and the kit's installer was not started: ENOSPC`), run.stderr);
  assert.deepEqual(shimCalls(fake.shimLog), []);
  assert.deepEqual(ownersState(repo), before);
  assert.deepEqual(keptIn(repo), []);
});

const UNKEPT = [
  ['a flagged file', NOTES],
  ['an ignored file', ENV_LOCAL],
  ['a tracked file', 'README.md'],
];

for (const [name, path] of UNKEPT) {
  test(`an undo that cannot keep the bytes it found leaves the file alone and names it: ${name}`, async () => {
    const { repo } = ownedProject();
    const fake = withoutRoom(failingWith({ [path]: SAVED }), 'creator-found-');

    const run = await runSetup(repo, fake.env, GO);

    assert.equal(run.status, 1, run.stdout);
    const last = lines(run.stderr).at(-1);
    assert.ok(last.startsWith(`${BROKE}; the setup could not put back ${path}`), run.stderr);
    assert.equal(last.includes(`the setup kept the copy of ${path} in ${keptIn(repo)[0]}`), path !== 'README.md', last);
    assert.equal(textAt(repo, path), SAVED);
    noFound(repo);
  });
}
