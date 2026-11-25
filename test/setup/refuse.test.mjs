import { ghCalls, git, lines, mergedProject, oldKitSource, releaseSource, runNode, runSetup, setupEnvironment, setupRecord, specOf, specWithoutBoard } from './support.mjs';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders } from '../support.mjs';

after(removeTempFolders);

const NO_SERVICE = { CSVTIDY_AUTOPILOT_URL: '', CSVTIDY_AUTOPILOT_TOKEN: '' };

test('TC-creator-setup-02 a kit whose newest tag cannot load the configuration stops the setup before it writes anything', async () => {
  const source = oldKitSource('v1');
  const { repo, main } = mergedProject(specWithoutBoard('go-cli'));
  const { env, log } = setupEnvironment({}, NO_SERVICE);

  const result = await runSetup(repo, env, ['--from', source.url]);

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.deepEqual(lines(result.stderr), ["the kit at v1 does not load this project's autopilot.config.json: roles.core.model is not a field"]);
  assert.equal(git(['status', '--porcelain', '--untracked-files=all'], repo), '');
  assert.deepEqual(git(['branch', '--list', '--format=%(refname:short)'], repo).split('\n'), ['main']);
  assert.equal(git(['rev-parse', 'main'], repo), main);
  assert.deepEqual(ghCalls(log), []);
  assert.equal(setupRecord(repo), null);
});

test('TC-creator-setup-02 the update check of an installed project refuses a kit file edited after the install', async () => {
  const source = releaseSource('v2');
  const { repo } = mergedProject(specWithoutBoard('go-cli'));
  const { env } = setupEnvironment({}, NO_SERVICE);
  assert.equal((await runSetup(repo, env, ['--from', source.url])).status, 0);
  git(['switch', '-q', 'creator/setup-kit'], repo);
  appendFileSync(join(repo, 'scripts/autopilot/shell.mjs'), 'export const local = true;\n');

  const update = runNode([join(repo, 'scripts/autopilot/kit/kit.mjs'), 'update', '--ref', 'v2'], repo);

  assert.equal(update.status, 1);
  assert.doesNotMatch(update.stdout, /already at/);
  assert.deepEqual(lines(update.stderr), ['kit: update refused, nothing changed:', '- scripts/autopilot/shell.mjs of the kit was edited in the project: its hash differs from the lock']);
});
