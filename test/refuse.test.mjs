import { emptyRepo, filesUnder, git, removeTempFolders, runBuild, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const tester = { group: 'mobile', level: 'device-android', title: 'mobile tester', description: 'Tests on a phone', duties: 'what a phone alone shows', reason: 'some behaviour exists only on a phone' };
const web = { folders: ['src/'], title: 'web engineer', description: 'Works in src/', duties: 'the page', reason: 'the page needs its writer' };

const FAULTS = [
  { example: 'a', secret: '7012345678:AAHfakeBotTokenValue000', field: 'secretVariables[0]', fault: (spec, secret) => ({ ...spec, secretVariables: [secret] }) },
  { example: 'b', secret: 'ghp_fakeTokenValue0000', field: 'service.tokenVariable', fault: (spec, secret) => ({ ...spec, service: { ...spec.service, tokenVariable: secret } }) },
  { example: 'c', secret: 'plainFakeBotValue4711', field: 'botToken', problem: 'holds a secret: name its environment variable instead', fault: (spec, secret) => ({ ...spec, botToken: secret }) },
  { example: 'd', field: 'roles.web.folders', fault: (spec) => ({ ...spec, roles: { core: { ...spec.roles.core, folders: ['src/'] }, web } }) },
  { example: 'e', field: 'testers.qa-mobile', fault: (spec) => ({ ...spec, testers: { 'qa-mobile': tester } }) },
  { example: 'f', label: 'with a token as a key of service', secret: 'ghp_fakeKeyTokenValue000', field: 'team spec: service has a key', problem: 'has a key that holds a secret', fault: (spec, secret) => ({ ...spec, service: { ...spec.service, [secret]: 'CSVTIDY_TOKEN' } }) },
  { example: 'g', label: 'with a token as a key at the top level', secret: '7012345678:AAHfakeKeyTokenValue00', field: 'team spec: the spec has a key', problem: 'has a key that holds a secret', fault: (spec, secret) => ({ [secret]: 'x', ...spec }) },
];

for (const { example, label, secret, field, problem, fault } of FAULTS) {
  test(`TC-autopilot-creator-05 (${example}) refuses a spec ${label ?? `whose ${field} does not fit`}`, () => {
    const repo = emptyRepo();
    const result = runBuild(fault(specOf('go-cli'), secret), repo);

    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(field), result.stderr);
    if (problem) assert.ok(result.stderr.includes(problem), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
    if (secret) {
      assert.ok(!result.stdout.includes(secret) && !result.stderr.includes(secret), 'the secret is in the output');
      for (const path of filesUnder(repo)) assert.ok(!readFileSync(join(repo, path), 'latin1').includes(secret), `the secret is in ${path}`);
    }
  });
}

test('the build refuses a role that holds a folder inside another of its own', () => {
  const repo = emptyRepo();
  const result = runBuild({ ...specOf('go-cli'), roles: { web: { ...web, folders: ['src/', 'src/web/'] } } }, repo);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /roles\.web\.folders holds a folder inside another of its own/);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

const ROLE_FAULTS = [
  ...['nobody', 'Lead', '', 1].map((value) => ({ key: 'review', value, shown: JSON.stringify(value), allowed: 'lead, reviewer' })),
  { key: 'model', value: 'gpt', shown: '"gpt"', allowed: 'haiku, sonnet, opus' },
];

for (const { key, value, shown, allowed } of ROLE_FAULTS) {
  test(`TC-creator-role-review-03 refuses roles.core.${key} of ${shown}`, () => {
    const spec = specOf('go-cli');
    const repo = emptyRepo();
    const result = runBuild({ ...spec, roles: { ...spec.roles, core: { ...spec.roles.core, [key]: value } } }, repo);

    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes(`roles.core.${key} must be one of ${allowed}`), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

test('TC-creator-role-review-04 refuses a review on a tester and writes nothing', () => {
  const repo = emptyRepo();
  const spec = specOf('go-cli');
  const result = runBuild({ ...spec, deviceCheck: { kind: 'emulator', serial: 'emulator-5554' }, testers: { 'qa-x': { ...tester, review: 'lead' } } }, repo);

  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes('testers.qa-x.review'), result.stderr);
  assert.equal(git(['status', '--porcelain'], repo), '');
});

test('the build refuses an owner.merges said in the owner\'s own voice, which the team\'s files would quote as the agent\'s', () => {
  for (const merges of ['I press Merge myself, squash only', 'Me, with the Merge button', 'My call, squash only']) {
    const repo = emptyRepo();
    const result = runBuild({ ...specOf('go-cli'), owner: { ...specOf('go-cli').owner, merges } }, repo);

    assert.equal(result.status, 1, merges);
    assert.ok(result.stderr.includes('owner.merges') && result.stderr.includes('The owner merges'), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
  }
});

test('the build refuses a task number in any text of the spec, naming its field, since the record holds the spec and the form check refuses it there', () => {
  const task = (goal) => ({ ...specOf('go-cli'), firstTasks: [{ title: 'Review the open issues', type: 'documentation', goal }] });
  const hash = (digits) => `#${digits}`;
  for (const goal of [`Read ${hash(321)} and ${hash(322)} against the code.`, `Read ${['PHA', 7].join('-')} against the code.`]) {
    const repo = emptyRepo();
    const result = runBuild(task(goal), repo);

    assert.equal(result.status, 1, goal);
    assert.ok(result.stderr.includes('firstTasks[0].goal') && result.stderr.includes('task number'), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
  }
  assert.equal(runBuild(task('Keep the colour #000 and the C# service.'), emptyRepo()).status, 0);
});
