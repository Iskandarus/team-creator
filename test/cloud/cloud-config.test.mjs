import { CLONE, removeTempFolders, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { loadConfig } from '../../scripts/autopilot/config/load.mjs';
import { LOCAL_CHECK, WHOLE_CHECK, imageTag, listedFiles, pageText, rawConfig, suiteFolders, tableProblems } from './checks-table.mjs';

after(removeTempFolders);

const REQUIRED_FILES = ['test/edit/record.test.mjs', 'test/edit/faults/git-calls-first.test.mjs', 'test/setup/named-kit/undo.test.mjs', 'test/setup/register/health.test.mjs'];

function loaded() {
  const before = process.env.AUTOPILOT_RESOURCES_DIR;
  process.env.AUTOPILOT_RESOURCES_DIR = tempFolder('resources-');
  try {
    return loadConfig(CLONE);
  } finally {
    if (before === undefined) delete process.env.AUTOPILOT_RESOURCES_DIR;
    else process.env.AUTOPILOT_RESOURCES_DIR = before;
  }
}

test('TC-cloud-checks-01 the installed kit loads the configuration with hybrid and the entry, the image of the page, the cpu and the memory', () => {
  const config = loaded();
  assert.equal(config.checks.runOn, 'hybrid');
  assert.deepEqual(Object.keys(rawConfig().remote).sort(), ['account', 'cpu', 'image', 'memory']);
  assert.equal(rawConfig().remote.account, 'main');
  const tag = imageTag(pageText());
  assert.match(tag, /^\w+$/);
  assert.equal(rawConfig().remote.image, `autopilot/autopilot-kit:${tag}`);
  assert.deepEqual(config.remote, rawConfig().remote);
});

test('TC-cloud-checks-02 the checks are the one for this computer and the whole suite, and every mark and file has its row and reason on the page', () => {
  const config = loaded();
  const [local, whole, ...rest] = config.checks.always;
  assert.deepEqual(rest, []);
  assert.deepEqual([local.name, whole.name], [LOCAL_CHECK, WHOLE_CHECK]);
  assert.equal(local.local, true);
  assert.ok(!whole.local && !whole.cheap);
  assert.ok(!local.cheap);
  const files = listedFiles(local);
  for (const required of REQUIRED_FILES) assert.ok(files.includes(required), `${required} is not listed`);
  const folders = suiteFolders();
  for (const file of files) {
    assert.ok(file.endsWith('.test.mjs'), `${file} is no test file`);
    assert.ok(existsSync(join(CLONE, file)), `${file} does not exist`);
    assert.ok(folders.some((folder) => file.startsWith(`${folder}/`)), `${file} lies under no folder the suite globs`);
  }
  assert.deepEqual(tableProblems(pageText(), config), []);
});

test('TC-cloud-checks-03 a missing row, an empty reason, an unlisted row and a check with both marks are each named', () => {
  const config = loaded();
  const page = pageText();
  assert.deepEqual(tableProblems(page.replace(/^\| `unit suite \(this computer only\)`.*$/m, ''), config), [`${LOCAL_CHECK} has no row`]);
  assert.deepEqual(tableProblems(page.replace(/^\| `test\/edit\/record\.test\.mjs` \|.*$/m, '| `test/edit/record.test.mjs` | |'), config), ['test/edit/record.test.mjs has no reason']);
  assert.deepEqual(tableProblems(page.replace(/^\| `test\/setup\/register\/health\.test\.mjs`.*$/m, ''), config), ['test/setup/register/health.test.mjs has no row']);
  config.checks.always[0].cheap = true;
  assert.deepEqual(tableProblems(page, config), [`${LOCAL_CHECK} has both marks`]);
});
