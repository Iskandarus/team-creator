import { specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proposalLines, under } from '../kit-profile/proposal/support.mjs';
import { SETTINGS } from './support.mjs';

const HEADING = '### The rights the settings do not fully hold';
const REFUSED = '- Files with secrets (`.env`): the settings refuse them to the file tools of Claude Code and to file commands it recognizes, such as `cat`, in every copy of the project the team works in. Only the instructions keep an agent from reading them another way: through a script, a search of a whole folder or a tool of an MCP server.';
const KEPT = '- Files with secrets (`.env`): the project keeps its own `.claude/settings.json`, so only the instructions keep an agent from reading them unless that file refuses it.';

const lastLine = (build) => under(proposalLines({ spec: { ...specOf('go-cli'), secretFiles: ['.env'] }, build }), HEADING).at(-1);

test('TC-secret-files-04 the description of a new team says what the settings refuse of the files with secrets and what only the instructions hold', () => {
  assert.equal(lastLine({}), REFUSED);
});

test('TC-secret-files-04 a project that keeps its own settings is told that only the instructions keep the files with secrets', () => {
  assert.equal(lastLine({ kept: [SETTINGS] }), KEPT);
});
