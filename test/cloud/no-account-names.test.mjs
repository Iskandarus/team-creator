import { CLONE, repoFiles } from '../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { findings, kindsIn } from './account-names.mjs';

const kitFiles = new Set([...Object.keys(JSON.parse(readFileSync(join(CLONE, 'autopilot-kit.lock.json'), 'utf8')).files), 'autopilot-kit.lock.json']);

function ownTextFiles() {
  const files = new Map();
  for (const path of repoFiles(CLONE).filter((name) => !kitFiles.has(name))) {
    let bytes;
    try {
      bytes = readFileSync(join(CLONE, path));
    } catch {
      continue;
    }
    if (!bytes.includes(0)) files.set(path, bytes.toString('utf8'));
  }
  return files;
}

const digits = '123456789012';
const hex = '0123456789abcdef0';
const SAMPLES = {
  'registry address': `${digits}.dkr.ecr.eu-west-1.amazonaws.com/x`,
  'account ARN': ['arn', 'aws', 'iam', '', digits, 'role/r'].join(':'),
  'subnet id': ['subnet', hex].join('-'),
  'security group id': ['sg', hex].join('-'),
  bucket: ['s3:/', 'my-checks-bucket/key'].join('/'),
};

test('TC-cloud-checks-05 no file of the repository, but the kit files, holds a name of the account', () => {
  const files = ownTextFiles();
  assert.ok(files.size > 100, `${files.size} files scanned`);
  assert.deepEqual(findings(files), []);
});

test('TC-cloud-checks-06 each kind of name is found by its file and kind, never by the match, and the placeholders and a hash are no name', () => {
  for (const [kind, sample] of Object.entries(SAMPLES)) {
    const found = findings(new Map([['docs/example.md', `see ${sample} here`]]));
    assert.deepEqual(found, [`docs/example.md: ${kind}`]);
    assert.ok(!found.join('\n').includes(sample));
  }
  assert.deepEqual(kindsIn('s3://<bucket>/checks/x <registry>/autopilot/x subnet-<id> <account> sg-<id>'), []);
  assert.deepEqual(kindsIn(`sha256 ${'7'.repeat(20)}${digits}${'9'.repeat(20)}`), []);
});

test('TC-cloud-checks-06 the same sample in a kit file is skipped', () => {
  const kitFile = [...kitFiles].find((name) => name !== 'autopilot-kit.lock.json');
  const scanned = ownTextFiles();
  assert.equal(scanned.has(kitFile), false);
  assert.equal(scanned.has('autopilot-kit.lock.json'), false);
});
