import { bytesUnder, machineHolding, ownersProject, ownersSetup, placedTag } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLONE, TEMP, filesUnder, removeTempFolders, tempFolder } from '../../support.mjs';
import { PINNED_TAG, fakeKit } from '../kit-check/support.mjs';
import { LOCK, namedSetup, onBranch, specNaming, useKitHooks, writeHook } from '../named-kit/support.mjs';
import { lines, mergedProject, releaseSource, runSetup } from '../support.mjs';

after(removeTempFolders);

const QUEUE_FOLDER = 'kit/scripts/autopilot/resources/';
const MARKER = '// The queue command of the fork.\n';
const STEP = 'node scripts/autopilot/resources/machine/place.mjs';
const PLACED = 'machine command placed';

let source;
before(() => {
  source = releaseSource(PINNED_TAG);
});

/** A fit fork tagged v99 whose queue command carries a marker, its commit-msg hook refusing every commit when `refusing`. */
function forkedQueue(refusing) {
  return fakeKit('v99', {
    change: (tree) => {
      const texts = tree.readAll(tree.paths(QUEUE_FOLDER).filter((path) => path.endsWith('.mjs')));
      tree.writeAll(new Map([...texts].map(([path, text]) => [path, `${text}${MARKER}`])));
      if (refusing) writeHook(tree, 'kit/.githooks/commit-msg', '#!/bin/sh\nexit 1\n');
    },
  });
}

for (const [name, refusing, status] of [['an install that ends', false, 0], ['an install that fails at its commit', true, 1]]) {
  test(`TC-kit-pin-v14-04 a fork never touches the queue command of the machine, and its step is printed for the owner: ${name}`, async () => {
    const fork = forkedQueue(refusing);
    const { repo } = mergedProject(specNaming({ source: fork.url, ref: 'v99' }));
    if (refusing) useKitHooks(repo);
    const machine = machineHolding(PINNED_TAG);
    const before = bytesUnder(machine);
    const fake = namedSetup({}, { AUTOPILOT_RESOURCES_DIR: machine });

    const result = await runSetup(repo, fake.env);

    assert.equal(result.status, status, result.stdout + result.stderr);
    assert.deepEqual(bytesUnder(machine), before);
    assert.equal(result.stdout.includes(PLACED), false, result.stdout);
    assert.equal(lines(result.stdout).filter((line) => line.includes(STEP)).length, 1, result.stdout);
    assert.deepEqual(fake.left(), []);
    if (refusing) assert.match(lines(result.stderr).at(-1), /^The setup stopped: git commit failed/);
    else assert.equal(JSON.parse(onBranch(repo, LOCK)).tag, 'v99');
  });
}

test("TC-kit-pin-v14-04 the owner's own kit places its queue command over an older one and says so in one line", async () => {
  const { repo } = ownersProject(source);
  const machine = machineHolding('v6');

  const result = await runSetup(repo, ownersSetup(source, machine).env);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(placedTag(machine), PINNED_TAG);
  assert.deepEqual(bytesUnder(machine), bytesUnder(machineHolding(PINNED_TAG)));
  assert.equal(lines(result.stdout).filter((line) => line.startsWith(`${PLACED} ${PINNED_TAG}: `)).length, 1, result.stdout);
  assert.equal(result.stdout.includes(STEP), false, result.stdout);
});

test('a setup a test runs with no resources folder of its own places the queue command in the temp folder of the test, never in the home folder', async () => {
  const { repo } = ownersProject(source);
  const home = tempFolder('kit-pin-home-');
  const fake = namedSetup({ standIn: source.url }, { HOME: home, USERPROFILE: home });

  const result = await runSetup(repo, fake.env);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(process.env.AUTOPILOT_RESOURCES_DIR, join(TEMP, 'machine-default'));
  assert.equal(placedTag(process.env.AUTOPILOT_RESOURCES_DIR), PINNED_TAG);
  assert.equal(existsSync(join(home, '.claude')), false);
});

const KIT_TEMP = join(CLONE, '.kit', 'kit', 'scripts', 'autopilot', 'test', 'support', 'temp.mjs');
const RUNS_AN_INSTALL = /setup\.mjs|register\.mjs|kit\/kit\.mjs|runKit|edit\.mjs/;

/** The modules `file` imports by a relative path, itself among them, each with its own. */
function reached(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return seen;
  seen.add(file);
  for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s+'(\.[^']+)'/g)) reached(resolve(dirname(file), path), seen);
  return seen;
}

test('every test file that names an install, a setup or an edit reaches the module that keeps its runs off the machine', () => {
  const folder = fileURLToPath(new URL('../../', import.meta.url));
  const files = filesUnder(folder).filter((path) => path.endsWith('.test.mjs')).map((path) => ({ path, modules: reached(join(folder, path)) }));
  const inTests = (modules) => [...modules].filter((module) => module.startsWith(resolve(folder)));
  const running = files.filter(({ modules }) => inTests(modules).some((module) => RUNS_AN_INSTALL.test(readFileSync(module, 'utf8'))));

  assert.ok(running.length > 0);
  assert.deepEqual(running.filter(({ modules }) => !modules.has(KIT_TEMP)).map(({ path }) => path), []);
});
