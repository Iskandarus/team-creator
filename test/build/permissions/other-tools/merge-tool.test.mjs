import { VARIANTS } from '../../kit-profile/support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { permissionsFor } from '../support.mjs';
import { denyingTool } from './matcher.mjs';

const MERGES = ['mcp__github__merge_pull_request', 'mcp__my_github__merge_pull_request', 'mcp__plugin_github_github__merge_pull_request', 'mcp__claude_ai_GitHub__merge_pull_request'];
const OTHERS = ['mcp__github__pull_request_read', 'mcp__github__create_pull_request', 'mcp__github__update_pull_request', 'mcp__github__pull_request_review_write', 'mcp__github__push_files'];

const { deny } = permissionsFor(VARIANTS.bot);

for (const name of MERGES) {
  test(`TC-deny-other-tools-03 the merge tool of a GitHub MCP server is denied under any server name: ${name}`, () => {
    assert.notDeepEqual(denyingTool(deny, name), []);
  });
}

for (const name of OTHERS) {
  test(`TC-deny-other-tools-03 another tool of the server is not denied: ${name}`, () => {
    assert.deepEqual(denyingTool(deny, name), []);
  });
}
