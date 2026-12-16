import { CLONE } from '../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const MODEL_SPECS = ['go-cli', 'python-pipeline', 'web-front-end', 'worked-example'].map((name) => `specs/${name}.json`);
const PROFILES = ['bmad-method.json', 'ccpm.json', 'spec-kit.json'];
const SCRIPT = join(CLONE, 'test', 'build', 'kit-profile', 'default-team.mjs');
const RECORD = join(CLONE, 'test', 'build', 'kit-profile', 'default-team.json');

const recordedRuns = () => readdirSync(join(CLONE, 'runs')).sort().filter((name) => existsSync(join(CLONE, 'runs', name, 'spec.json'))).map((name) => `runs/${name}/spec.json`);

test('TC-example-kit-profiles-06 the default team is read from the model specs and the recorded runs alone, with the example profiles in specs/kits/', async () => {
  const { SPECS, recordedHashes, teamHashes } = await import('../kit-profile/default-team.mjs');

  assert.deepEqual(readdirSync(join(CLONE, 'specs', 'kits')).sort(), PROFILES);
  assert.deepEqual(SPECS, [...MODEL_SPECS, ...recordedRuns()]);
  assert.deepEqual(SPECS.filter((spec) => spec.startsWith('specs/kits/')), []);
  assert.deepEqual(teamHashes(), recordedHashes());
});

test('TC-example-kit-profiles-06 recording the default team again leaves its record byte for byte', () => {
  const before = readFileSync(RECORD);

  const run = spawnSync(process.execPath, [SCRIPT], { cwd: CLONE, encoding: 'utf8', windowsHide: true });

  const now = readFileSync(RECORD);
  if (!now.equals(before)) writeFileSync(RECORD, before);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(now.equals(before), 'default-team.json changed');
});
