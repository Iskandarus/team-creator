import { CLONE, KIT, removeTempFolders, repoFiles, tempFolder } from '../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { cloudsIn } from '../../../setup/kit-check/settings/clouds.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { swap } from '../../setup/kit-check/support.mjs';
import { ASKED, assertStopped, without } from '../kit-settings/support.mjs';
import { profileFile } from '../../setup/kit-profile/support.mjs';
import { forkSpec } from '../described-kit/support.mjs';
import { cloudSpec, listedWith } from './support.mjs';

after(removeTempFolders);

const GUIDE = '.claude/skills/autopilot/references/remote-checks.md';
const TITLE = /^# Remote checks on (.+)$/m;
const OWNED = ['build/', 'edit/', 'setup/', 'templates/', 'references/', 'guide.md', 'SKILL.md'];
const ENTRY = {
  profile: 'a-profile-name', region: 'eu-central-1', cluster: 'a-cluster-name', bucket: 'a-bucket-name', subnets: ['subnet-0123456789abcdef0'],
  securityGroup: 'sg-0123456789abcdef0', executionRole: 'arn:aws:iam::123456789012:role/a-role-name', cpu: 1024, memory: 2048,
};

const guide = () => readFileSync(join(KIT, GUIDE), 'utf8').replace(/\r\n/g, '\n');
const pinnedName = () => TITLE.exec(guide())[1];

function pinnedSteps() {
  const [, after] = guide().split('\n## What the owner sets up\n');
  return after.split('\n## ')[0].trim();
}

const changedGuide = (change) => forkKit((tree) => tree.edit(`kit/${GUIDE}`, change));
const onFork = ({ url }) => listedWith(['--from', url, '--ref', 'v3']);

test('TC-heavy-runs-05 (a) the cloud of the pinned kit and its steps are what its own file says', () => {
  const { status, answer } = listedWith();

  assert.deepEqual([status, answer.ok], [0, true]);
  assert.deepEqual(answer.clouds, [{ name: pinnedName(), steps: pinnedSteps() }]);
  assert.ok(answer.settings.includes('checks.runOn'));
  assert.equal('account' in answer, false);
});

test('TC-heavy-runs-05 (b) a fork names its own cloud', () => {
  const { status, answer } = onFork(changedGuide((text) => swap(text, TITLE, '# Remote checks on Example Cloud')));

  assert.equal(status, 0);
  assert.deepEqual(answer.clouds, [{ name: 'Example Cloud', steps: pinnedSteps() }]);
});

test('TC-heavy-runs-05 (c) a kit without the choice has no cloud, and a build that names one stops', () => {
  const kit = forkKit(without(['checks.runOn']));
  const { status, answer } = onFork(kit);

  assert.equal(status, 0);
  assert.deepEqual([answer.clouds, answer.lacks, answer.settings], [[], ['checks.runOn'], ASKED.filter((name) => name !== 'checks.runOn')]);
  assertStopped(cloudSpec({ kit: { source: kit.url, ref: 'v3' } }), `the kit at v3 of ${kit.url} has no setting checks.runOn, and nothing was written: leave it out of the team spec, or name a kit that has it`);
});

test('TC-heavy-runs-05 the entry of the account is checked on this computer, and none of its values is printed', () => {
  const machine = tempFolder('accounts-');
  const file = join(machine, 'cloud-accounts.json');
  const answered = () => listedWith(['--account', 'main'], { machine });

  const missing = answered();
  assert.equal(missing.status, 0);
  assert.deepEqual(missing.answer.account, { name: 'main', ok: false, reason: "cloud-accounts.json: the file is missing in the folder of the machine's shared files." });

  writeFileSync(file, JSON.stringify({ main: ENTRY }));
  const whole = answered();
  assert.deepEqual([whole.status, whole.answer.account], [0, { name: 'main', ok: true }]);

  writeFileSync(file, JSON.stringify({ main: { ...ENTRY, bucket: 'A-Bucket-Name' } }));
  const wrong = answered();
  assert.deepEqual([wrong.status, wrong.answer.account], [0, { name: 'main', ok: false, reason: 'cloud-accounts.json: main.bucket is missing or not of its form.' }]);

  const values = [...Object.values(ENTRY).flat().filter((value) => typeof value === 'string'), '123456789012', 'A-Bucket-Name'];
  for (const { text } of [missing, whole, wrong]) assert.deepEqual(values.filter((value) => text.includes(value)), []);
});

test('TC-heavy-runs-05 no file of the creator holds the name of the cloud', () => {
  const name = pinnedName().toLowerCase();
  const files = repoFiles(CLONE).filter((path) => OWNED.some((owned) => (owned.endsWith('/') ? path.startsWith(owned) : path === owned)));

  assert.ok(files.length > 50, `${files.length} files`);
  assert.deepEqual(files.filter((path) => readFileSync(join(CLONE, path), 'utf8').toLowerCase().includes(name)), []);
});

test('a name of an account that is not of its form is not repeated', () => {
  const { text, answer } = listedWith(['--account', '123456789012']);

  assert.deepEqual(answer.account, { ok: false, reason: 'autopilot.config.json: remote.account is missing or not of its form.' });
  assert.ok(!text.includes('123456789012'));
});

test('a kit whose profile lacks the checks in the cloud offers none, whatever its file says', () => {
  const { answer } = listedWith(['--profile', profileFile(forkSpec(forkKit()).kit.profile)]);

  assert.deepEqual([answer.ok, answer.clouds], [true, []]);
});

test('a kit whose file has no such title or no steps of the owner offers no cloud', () => {
  const clouds = (text) => cloudsIn({ entryOf: () => (text === undefined ? undefined : { bytes: Buffer.from(text) }), pathsIn: () => [] });
  const steps = '## What the owner sets up\n\nA cluster.\n';

  assert.deepEqual(clouds(undefined), []);
  assert.deepEqual(clouds(`# Checks elsewhere\n\n${steps}`), []);
  assert.deepEqual(clouds('# Remote checks on Example Cloud\n\n## The modes\n\nTwo.\n'), []);
  assert.deepEqual(clouds(`# Remote checks on Example Cloud\r\n\r\n${steps.replaceAll('\n', '\r\n')}\r\n## More\r\n`), [{ name: 'Example Cloud', steps: 'A cluster.' }]);
});
