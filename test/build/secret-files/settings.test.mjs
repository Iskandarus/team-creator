import { emptyRepo, removeTempFolders } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { profileWithout } from '../kit-profile/support.mjs';
import { addedRules, settingsWith } from './support.mjs';

after(removeTempFolders);

const inFolder = (folder) => ({ changes: { worktrees: { folder, copy: [] } } });

test('TC-secret-files-02 the settings refuse to read a file with secrets after every entry they had, and change nothing else', () => {
  const { permissions: { deny: before, ...allowed }, ...others } = settingsWith([]);
  const { permissions: { deny, ...allowedNow }, ...othersNow } = settingsWith(['config/local.env']);

  assert.equal(before.length, 43);
  assert.deepEqual(deny, [...before, 'Read(/config/local.env)', 'Read(//**/csvtidy-wt/*/config/local.env)']);
  assert.equal(deny.length, 45);
  assert.deepEqual([allowedNow, othersNow], [allowed, others]);
});

const ADDED = [
  ['one file written in two ways', ['./.env', '.env'], {}, ['Read(/.env)', 'Read(//**/csvtidy-wt/*/.env)']],
  ['a folder', ['secrets/'], {}, ['Read(/secrets/**)', 'Read(//**/csvtidy-wt/*/secrets/**)']],
  ['a kit without worktrees', ['config/local.env'], { profile: profileWithout(['worktrees']) }, ['Read(/config/local.env)']],
];

for (const [label, files, options, rules] of ADDED) {
  test(`TC-secret-files-02 the rules of ${label}`, () => {
    assert.deepEqual(addedRules(files, options), rules);
  });
}

const EDGES = [
  ['the whole project', ['.', './'], {}, []],
  ['a name with a line break', ['a\nb.env', 'a\rb.env'], {}, []],
  ['a name that ends in spaces', ['key  '], {}, ['Read(/key\\ \\ )', 'Read(//**/csvtidy-wt/*/key\\ \\ )']],
  ['a worktree folder that ends in no name', ['.env'], inFolder('../..'), ['Read(/.env)']],
  ['a worktree folder written the Windows way with a slash at its end', ['.env'], inFolder('..\\wt [a]\\'), ['Read(/.env)', 'Read(//**/wt \\[a\\]/*/.env)']],
];

for (const [label, files, options, rules] of EDGES) {
  test(`the rules of ${label}`, () => {
    assert.deepEqual(addedRules(files, options), rules);
  });
}

const AS_WRITTEN = ['config/[local] (2024)/a*b?.env', '.env', '!keep.env'];
const WORKTREE = 'home/csvtidy-wt/core-slug/';
const REFUSED = [...AS_WRITTEN, ...AS_WRITTEN.map((path) => `${WORKTREE}${path}`)];
const FREE = ['config/l (2024)/axb1.env', 'config/[local] (2024)/axb1.env', 'app/.env', '.env.example', 'keep.env', 'home/other/core-slug/.env', `${WORKTREE}app/.env`];

/** The rules as lines of a `.gitignore`, a path from the root of the file system read as one from the root of the repository. */
const ignoreLines = (rules) => rules.map((rule) => /^Read\(\/?(\/.*)\)$/.exec(rule)[1]);

function ignoredBy(lines, paths) {
  const repo = emptyRepo();
  writeFileSync(join(repo, '.gitignore'), `${lines.join('\n')}\n`);
  const { status, stdout, stderr } = spawnSync('git', ['check-ignore', '--no-index', '-z', '--stdin'], { cwd: repo, encoding: 'utf8', input: paths.join('\0') });
  assert.ok([0, 1].includes(status), stderr);
  return stdout.split('\0').filter(Boolean);
}

test('TC-secret-files-03 git reads the rules as the files with secrets alone, as they are written, in the main folder and in a worktree', () => {
  assert.deepEqual(ignoredBy(ignoreLines(addedRules(AS_WRITTEN)), [...REFUSED, ...FREE]), REFUSED);
});
