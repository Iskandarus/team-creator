import { INSTALLED, commitInstalled, kitEntry, readKits } from '../../setup/installed-kit/support.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { commitFiles, goProject } from '../../build/described-kit/support.mjs';
import { git, removeTempFolders, tempFolder } from '../../support.mjs';

after(removeTempFolders);

const withoutKits = ({ kits, ...rest }) => rest;

for (const name of Object.keys(INSTALLED)) {
  test(`TC-installed-kit-01 the read step names ${name} by its mark and keeps its folders out of uncovered`, () => {
    const { repo } = goProject();
    const before = readKits(repo);
    commitInstalled(repo, [name]);

    const read = readKits(repo);

    assert.deepEqual(read.kits, [kitEntry(name)]);
    const top = `${INSTALLED[name].mark.split('/')[0]}/`;
    assert.equal(read.uncovered.includes(top), false, read.uncovered.join(', '));
    assert.deepEqual(read.uncovered, ['cmd/', 'internal/', 'src/']);
    assert.deepEqual(withoutKits(read), withoutKits(before));
    assert.deepEqual(before.kits, []);
  });
}

test('TC-installed-kit-01 a top folder that holds a file of the project beside the kit files stays in uncovered', () => {
  const { repo } = goProject();
  commitFiles(repo, { '.claude/tools/run.sh': '#!/bin/sh\n' }, 'Add a tool');
  commitInstalled(repo, ['ccpm']);

  const read = readKits(repo);

  assert.deepEqual(read.kits, [kitEntry('ccpm')]);
  assert.deepEqual(read.uncovered, ['.claude/', 'cmd/', 'internal/', 'src/']);
});

test('TC-installed-kit-02 a project with no mark has no kit', () => {
  const { repo } = goProject();

  assert.deepEqual(readKits(repo).kits, []);
});

test('TC-installed-kit-02 an untracked .specify/ is no kit', () => {
  const { repo } = goProject();
  for (const [path, text] of Object.entries(INSTALLED['spec-kit'].files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  }

  assert.deepEqual(readKits(repo).kits, []);
});

/** Writes the files spec-kit leaves in a project into `repo` and stages them, committing nothing. */
function stageSpecKit(repo) {
  for (const [path, text] of Object.entries(INSTALLED['spec-kit'].files)) {
    mkdirSync(join(repo, path, '..'), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '--', ...Object.keys(INSTALLED['spec-kit'].files)], repo);
}

test('TC-installed-kit-02 a .specify/ staged but not committed is no kit', () => {
  const { repo } = goProject();
  stageSpecKit(repo);

  assert.deepEqual(readKits(repo).kits, []);
});

test('TC-installed-kit-02 a repository with no commit and a staged .specify/ has no kit', () => {
  const repo = join(tempFolder('installed-kit-unborn-'), 'project');
  mkdirSync(repo);
  git(['init', '-q', '-b', 'main'], repo);
  stageSpecKit(repo);

  assert.deepEqual(readKits(repo).kits, []);
});

test('TC-installed-kit-02 the marks of spec-kit and ccpm give two kits sorted by example name', () => {
  const { repo } = goProject();
  commitInstalled(repo, ['spec-kit', 'ccpm']);

  const read = readKits(repo);

  assert.deepEqual(read.kits, [kitEntry('ccpm'), kitEntry('spec-kit')]);
  assert.deepEqual(read.uncovered, ['cmd/', 'internal/', 'src/']);
});
