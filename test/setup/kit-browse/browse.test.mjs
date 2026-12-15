import { USAGE } from '../../../setup/kit-check/browse.mjs';
import { TASKS, answerOf, browsedKit, runBrowse } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';

after(removeTempFolders);

const refuses = (run, reason, pin) => {
  assert.equal(run.status, 1);
  assert.deepEqual(answerOf(run).reason, reason);
  assert.deepEqual(answerOf(run).pin, pin);
  assert.equal(run.stdout.includes('"files"'), false);
  assert.deepEqual(run.left, []);
};

test('TC-kit-browse-01 lists the regular files of a kit at a tag, skips the symlink and runs nothing', () => {
  const marker = join(tempFolder('kit-browse-marker-'), 'marker');
  const kit = browsedKit(marker);

  const run = runBrowse(['--from', kit.url, '--ref', 'v1']);

  assert.equal(run.status, 0);
  assert.equal(run.stdout, `${JSON.stringify({ ok: true, source: kit.url, pin: { tag: 'v1' }, commit: kit.commit, files: ['README.md', 'bin/kit.sh', 'templates/tasks.md'], skipped: ['link'] })}\n`);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(run.left, []);
});

test('TC-kit-browse-02 prints the text of one plain file and refuses a symlink and a missing path', () => {
  const kit = browsedKit(join(tempFolder('kit-browse-marker-'), 'marker'));

  const run = runBrowse(['--from', kit.url, '--ref', 'v1', '--file', 'templates/tasks.md']);

  assert.equal(run.status, 0);
  assert.equal(run.stdout, `${JSON.stringify({ ok: true, source: kit.url, pin: { tag: 'v1' }, commit: kit.commit, path: 'templates/tasks.md', text: TASKS })}\n`);
  assert.deepEqual(run.left, []);
  for (const path of ['link', 'none.md']) refuses(runBrowse(['--from', kit.url, '--ref', 'v1', '--file', path]), `the kit at v1 of ${kit.url} holds no plain file ${path}`, { tag: 'v1' });
});

test('TC-kit-browse-03 refuses a commit only a pull ref holds, then lists it once main holds it', () => {
  const kit = loopKit();
  const unrelated = git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit-tree', '4b825dc642cb6eb9a060e54bf8d69288fbee4904', '-m', 'unrelated'], kit.bare);
  git(['update-ref', 'refs/pull/1/head', kit.commit], kit.bare);
  git(['update-ref', 'refs/heads/main', unrelated], kit.bare);

  refuses(runBrowse(['--from', kit.url, '--commit', kit.commit]), `the kit at ${kit.commit} of ${kit.url} is on no branch and no tag of its source`, { commit: kit.commit });

  git(['update-ref', 'refs/heads/main', kit.commit], kit.bare);
  const run = runBrowse(['--from', kit.url, '--commit', kit.commit]);
  assert.equal(run.status, 0);
  assert.deepEqual(answerOf(run).files, ['loop.sh', 'tasks.md']);
  assert.deepEqual(run.left, []);
});

test('TC-kit-browse-04 refuses a missing source and a missing tag, and the usage on wrong arguments', () => {
  const kit = browsedKit(join(tempFolder('kit-browse-marker-'), 'marker'));
  const missing = `${kit.url}-none`;
  const commit = 'a'.repeat(40);

  refuses(runBrowse(['--from', missing, '--ref', 'v1']), `the source ${missing} does not exist or cannot be read`, { tag: 'v1' });
  refuses(runBrowse(['--from', kit.url, '--ref', 'v9']), `the tag v9 does not exist in ${kit.url}`, { tag: 'v9' });
  for (const args of [[], ['--ref', 'v1'], ['--from', kit.url], ['--from', kit.url, '--ref', 'v1', '--commit', commit], ['--from', kit.url, '--commit', 'abc']]) {
    const run = runBrowse(args);
    assert.deepEqual([run.status, run.stdout, run.stderr.replace(/\r\n/g, '\n') === `${USAGE}\n`, run.left], [2, '', true, []]);
  }
});
