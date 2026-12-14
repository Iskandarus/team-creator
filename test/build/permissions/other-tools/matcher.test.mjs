import assert from 'node:assert/strict';
import { test } from 'node:test';
import { denyingPowerShell, denyingTool, matchesPowerShell, powerShellPartsOf } from './matcher.mjs';

const MATCHED = [
  ['PowerShell(git commit *)', 'git commit'],
  ['PowerShell(git commit *)', 'GIT Commit -m x'],
  ['PowerShell(Remove-Item* -r* -fo*)', 'remove-item build -RECURSE -FORCE'],
  ['PowerShell(Get-ChildItem)', 'get-childitem'],
];

const NOT_MATCHED = [
  ['PowerShell(Get-ChildItem *)', 'gci build'],
  ['PowerShell(Get-ChildItem)', 'Get-ChildItem build'],
  ['PowerShell(git push -f*)', 'Set-Location x; git push -f'],
  ['Bash(git commit *)', 'git commit'],
  ['mcp__github__merge_pull_request', 'mcp__github__merge_pull_request'],
];

const PARTS = [
  ['a; b | c && d || e\nf', ['a', 'b', 'c', 'd', 'e', 'f']],
  ['git commit -m "a; b | c" -m \'d && e\'', ['git commit -m "a; b | c" -m \'d && e\'']],
  ['Write-Output "a`"; b"; c', ['Write-Output "a`"; b"', 'c']],
  ['Get-ChildItem "D:\\x\\"; c', ['Get-ChildItem "D:\\x\\"', 'c']],
];

test('the matcher reads a PowerShell rule in any case and by the typed name, and no rule of another tool', () => {
  for (const [entry, command] of MATCHED) assert.equal(matchesPowerShell(entry, command), true, `${entry} ${command}`);
  for (const [entry, command] of NOT_MATCHED) assert.equal(matchesPowerShell(entry, command), false, `${entry} ${command}`);
});

test('the matcher splits a PowerShell line at its separators outside quotes and takes off no wrapper', () => {
  for (const [line, parts] of PARTS) assert.deepEqual(powerShellPartsOf(line), parts, line);
  assert.deepEqual(denyingPowerShell(['PowerShell(git push -f*)'], 'timeout 30 git push -f'), []);
});

test('the matcher reads a star in the name of a tool as any text and matches the whole name', () => {
  const entries = ['mcp__github__merge', 'mcp__*__merge', 'Bash(mcp__a__merge)'];

  assert.deepEqual(denyingTool(entries, 'mcp__github__merge'), ['mcp__github__merge', 'mcp__*__merge']);
  assert.deepEqual(denyingTool(entries, 'mcp__a__merge'), ['mcp__*__merge']);
  assert.deepEqual(denyingTool(entries, 'mcp__a__merge_now'), []);
});
