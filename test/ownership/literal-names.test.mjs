import { emptyRepo, git, removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { hashOf, ownersOf } from '../../build/ownership.mjs';

after(removeTempFolders);

const TEXT = 'what the build wrote\n';
const FAULT_LINE = 'fatal: the test failed this git call';

const recordedFor = (path) => ({ hashes: { [path]: hashOf(Buffer.from(TEXT)) } });

function writeAt(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function projectWith({ rule, tracked, forced = false }) {
  const repo = emptyRepo();
  writeAt(repo, '.gitignore', `${rule}\n`);
  writeAt(repo, tracked, TEXT);
  git(['add', '.gitignore'], repo);
  git(['add', ...(forced ? ['-f'] : []), '--', tracked], repo);
  git(['commit', '-q', '-m', 'Commit the rules and a tracked file'], repo);
  return repo;
}

function projectOfOneA() {
  const repo = projectWith({ rule: 'a\\[b\\].txt', tracked: 'ab.txt' });
  writeAt(repo, 'a[b].txt', TEXT);
  return repo;
}

const EXAMPLES = [
  { label: '(a) a[b].txt beside a tracked ab.txt, hash recorded', path: 'a[b].txt', rule: 'a\\[b\\].txt', tracked: 'ab.txt', record: recordedFor('a[b].txt') },
  { label: '(b) docs/[x]/notes.md beside a tracked docs/x/notes.md, hash recorded', path: 'docs/[x]/notes.md', rule: 'docs/\\[x\\]/', tracked: 'docs/x/notes.md', record: recordedFor('docs/[x]/notes.md') },
  { label: '(c) a[b].txt beside a tracked ab.txt, no hash recorded', path: 'a[b].txt', rule: 'a\\[b\\].txt', tracked: 'ab.txt', record: { hashes: {} } },
];

for (const { label, path, rule, tracked, record } of EXAMPLES) {
  test(`TC-ownership-literal-names-01 an untracked owner's file the project ignores is judged ignored by its name: ${label}`, () => {
    const repo = projectWith({ rule, tracked });
    writeAt(repo, path, TEXT);

    const { team, owner } = ownersOf(repo, record, [path]);

    assert.deepEqual(team, []);
    assert.deepEqual(owner, [{ path, reason: 'git ignores it' }]);
  });
}

test('TC-ownership-literal-names-02 an untracked a[b].txt is judged by the rules that match its name, not by the rule of a tracked ab.txt', () => {
  const repo = projectWith({ rule: 'ab.txt', tracked: 'ab.txt', forced: true });
  writeAt(repo, 'a[b].txt', TEXT);

  const { team, owner } = ownersOf(repo, recordedFor('a[b].txt'), ['a[b].txt']);

  assert.deepEqual(team, ['a[b].txt']);
  assert.deepEqual(owner, []);
});

test('TC-ownership-literal-names-03 an ignored folder with a tracked file inside stays not a plain file, not ignored', () => {
  const repo = projectWith({ rule: 'folder.md/', tracked: 'folder.md/inside.md', forced: true });

  const { team, owner } = ownersOf(repo, recordedFor('folder.md'), ['folder.md']);

  assert.deepEqual(team, []);
  assert.deepEqual(owner, [{ path: 'folder.md', reason: 'it is not a plain file' }]);
});

test('TC-ownership-literal-names-04 a git check-ignore that fails on a[b].txt stops the ownership rule with its error', (t) => {
  const repo = projectOfOneA();
  const original = childProcess.spawnSync;
  const failsHere = (command, args, options) => command === 'git' && Array.isArray(args) && args[0] === 'check-ignore' && String(options?.input ?? '').split('\0').includes('a[b].txt');
  childProcess.spawnSync = function spawnSync(command, args, options) {
    if (!failsHere(command, args, options)) return original.call(this, command, args, options);
    const text = (value) => (options?.encoding ? value : Buffer.from(value));
    return { pid: 0, output: [null, text(''), text(`${FAULT_LINE}\n`)], stdout: text(''), stderr: text(`${FAULT_LINE}\n`), status: 128, signal: null };
  };
  syncBuiltinESMExports();
  t.after(() => {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  });

  let result;
  assert.throws(
    () => {
      result = ownersOf(repo, recordedFor('a[b].txt'), ['a[b].txt']);
    },
    (error) => error instanceof Error && error.message.startsWith(`git check-ignore failed: ${FAULT_LINE}`),
  );
  assert.equal(result?.team, undefined);
});
