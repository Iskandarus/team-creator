import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matches } from '../matcher.mjs';
import { denyingTool } from './matcher.mjs';

test('the matcher reads a star in the name of a tool as any text and matches the whole name', () => {
  const entries = ['mcp__github__merge', 'mcp__*__merge', 'Bash(mcp__a__merge)'];

  assert.deepEqual(denyingTool(entries, 'mcp__github__merge'), ['mcp__github__merge', 'mcp__*__merge']);
  assert.deepEqual(denyingTool(entries, 'mcp__a__merge'), ['mcp__*__merge']);
  assert.deepEqual(denyingTool(entries, 'mcp__a__merge_now'), []);
  assert.deepEqual(denyingTool(['mcp__a.b__merge'], 'mcp__axb__merge'), []);
});

test('the Bash matcher answers false for an entry of another tool', () => {
  assert.equal(matches('mcp__github__merge_pull_request', 'mcp__github__merge_pull_request'), false);
  assert.equal(matches('mcp__*__merge_pull_request', 'gh pr merge 5'), false);
  assert.equal(matches('PowerShell(git push *)', 'git push origin main'), false);
  assert.equal(matches('Bash(git push *)', 'git push origin main'), true);
});
