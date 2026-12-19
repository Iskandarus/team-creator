import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, goProject } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders } from '../../support.mjs';
import { branches, runRead } from '../support.mjs';

after(removeTempFolders);

const LOCK = 'autopilot-kit.lock.json';
const OTHER = 'https://example.org/other/kit.git';
const COMMIT = 'c'.repeat(40);
const lockOf = (source, ...tag) => JSON.stringify({ source, ...(tag.length === 0 ? { tag: 'v3' } : tag[0] === undefined ? {} : { tag: tag[0] }), commit: COMMIT, files: {} });

function read(lock) {
  const { repo } = goProject();
  if (lock !== undefined) commitFiles(repo, { [LOCK]: lock }, 'Add the kit lock');
  const before = git(['status', '--porcelain', '--untracked-files=all'], repo);
  const run = runRead(repo);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim().split('\n').length, 1, 'one line of output');
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), before);
  assert.deepEqual(branches(repo), ['main']);
  return { kitLock: JSON.parse(run.stdout).kitLock, stdout: run.stdout };
}

test('TC-kit-in-the-call-03 no tracked lock gives null', () => {
  assert.equal(read().kitLock, null);
});

test('TC-kit-in-the-call-03 a lock of another kit gives its source and tag', () => {
  assert.deepEqual(read(lockOf(OTHER)).kitLock, { kind: 'other', source: OTHER, tag: 'v3' });
});

for (const source of ['https://github.com/Iskandarus/autopilot-kit', 'https://github.com/Iskandarus/autopilot-kit.git', 'git@github.com:Iskandarus/autopilot-kit.git']) {
  test(`TC-kit-in-the-call-03 the default kit's source ${source} gives default`, () => {
    assert.deepEqual(read(lockOf(source)).kitLock, { kind: 'default' });
  });
}

for (const [name, tag] of [['no tag', undefined], ['a null tag', null], ['a bad tag', 'v3..x']]) {
  test(`TC-kit-in-the-call-04 a lock with ${name} is unusable`, () => {
    assert.deepEqual(read(lockOf(OTHER, tag)).kitLock, { kind: 'unusable', source: OTHER, tag: null });
  });
}

test('TC-kit-in-the-call-04 a source that is not an address is unusable and not printed', () => {
  const { kitLock, stdout } = read(lockOf('not a url'));
  assert.deepEqual(kitLock, { kind: 'unusable', source: null, tag: 'v3' });
  assert.equal(stdout.includes('not a url'), false);
});

test('TC-kit-in-the-call-04 an https user name makes the lock unusable and is not printed', () => {
  const { kitLock, stdout } = read(lockOf('https://user@example.org/k.git'));
  assert.equal(kitLock.kind, 'unusable');
  assert.equal(kitLock.source, null);
  assert.equal(stdout.includes('user'), false);
  assert.equal(stdout.includes('example.org'), false);
});

test('TC-kit-in-the-call-04 a password in a lock is never printed', () => {
  const { kitLock, stdout } = read(lockOf('https://user:secretpw@example.org/k.git'));
  assert.equal(kitLock.kind, 'unusable');
  assert.equal(stdout.includes('secretpw'), false);
});

test('TC-kit-in-the-call-04 an untracked lock on disk gives null', () => {
  const { repo } = goProject();
  writeFileSync(join(repo, LOCK), lockOf(OTHER));
  const run = runRead(repo);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).kitLock, null);
});

for (const [name, text] of [['empty', ''], ['invalid JSON', '{not json'], ['an array', '[]'], ['no source', '{"tag":"v1"}'], ['a source that is no string', '{"source":5,"tag":"v1"}']]) {
  test(`TC-kit-in-the-call-05 a lock that is ${name} is unreadable`, () => {
    assert.deepEqual(read(text).kitLock, { kind: 'unreadable' });
  });
}
