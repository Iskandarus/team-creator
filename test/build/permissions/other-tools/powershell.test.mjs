import { VARIANTS } from '../../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { denying } from '../matcher.mjs';
import { LEFT, STOPPED, permissionsFor } from '../support.mjs';
import { denyingPowerShell } from './matcher.mjs';

const ALIASES = ['rm', 'ri', 'del', 'erase', 'rd', 'rmdir'];

const STOPPED_TOO = [
  'git reset --hard HEAD~1',
  'git clean -fd',
  'git stash',
  'git branch -D core/x',
  'rm -rf build',
  'GIT Push origin core/x --Force',
  'Set-Location ../wt; git push --force',
  'git push origin HEAD:Main',
  'gh pr Merge 5',
];

const REMOVALS = [
  'Remove-Item -Recurse -Force build',
  'Remove-Item build -Force -Recurse',
  'Remove-Item -Path build -r -fo',
  'remove-item build -RECURSE -FORCE',
  'Remove-Item build -Recurse:$true -Force',
  'Get-ChildItem build | Remove-Item -Recurse -Force',
  ...ALIASES.map((alias) => `${alias} -Recurse -Force build`),
];

const NOT_REMOVALS = [
  'Remove-Item notes.txt',
  'Remove-Item notes.txt -Force',
  'Remove-Item core-report.txt -Force',
  'Remove-Item build -Recurse',
  'Remove-Item build -Recurse -Filter *.tmp',
  'Get-ChildItem -Recurse -Force',
  'Remove-Item a.txt -Force; Get-ChildItem -Recurse',
];

const { deny } = permissionsFor(VARIANTS.bot);
const ofPowerShell = deny.filter((entry) => entry.startsWith('PowerShell('));

for (const line of [...STOPPED, ...STOPPED_TOO]) {
  test(`TC-deny-other-tools-02 what Bash may not run is denied in PowerShell: ${line}`, () => {
    assert.notDeepEqual(denyingPowerShell(ofPowerShell, line), []);
  });
}

for (const line of REMOVALS) {
  test(`TC-deny-other-tools-03 a forced removal of a folder is denied in PowerShell: ${line}`, () => {
    assert.notDeepEqual(denyingPowerShell(ofPowerShell, line), []);
  });
}

for (const line of NOT_REMOVALS) {
  test(`TC-deny-other-tools-03 another removal and a listing are not denied in PowerShell: ${line}`, () => {
    assert.deepEqual(denyingPowerShell(ofPowerShell, line), []);
  });
}

for (const line of LEFT) {
  test(`TC-deny-other-tools-04 a push of a task's branch, a commit and a read are not denied in PowerShell: ${line}`, () => {
    assert.deepEqual(denyingPowerShell(deny, line), []);
  });
}

test('TC-deny-other-tools-04 the safe removal of a branch is denied in PowerShell, which ignores case, and free in Bash', () => {
  assert.deepEqual(denyingPowerShell(deny, 'git branch -d core/x'), ['PowerShell(git branch -D *)']);
  assert.deepEqual(denying(deny, 'git branch -d core/x'), []);
});
