import { specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editLines, loopOn, proposalLines, under } from '../kit-profile/proposal/support.mjs';
import { RAW_VARIANTS } from '../kit-profile/support.mjs';
import { READING, SETTINGS, secretSpec, vault, withTools } from './support.mjs';

const SECTION = '### The rights the settings do not fully hold';
const WRITE = '- Where an agent writes: only the instructions keep `core` and `docs` to their own folders and `fixer` to the files it is given. The settings stop none of them from changing another file.';
const CHANGE = '- Changing nothing: `test-designer` and `reviewer` have no tool that edits files, but a command they run can still change something.';
const MERGE = '- Merging, pushing to `main` and forcing a push: the settings refuse the usual commands, but another spelling or a script gets round them. Protecting `main` on GitHub is the stronger guard.';
const MERGE_KEPT = '- Merging, pushing to `main` and forcing a push: the project keeps its own `.claude/settings.json`, so only the instructions hold these unless that file refuses them.';
const COMMANDS = '- Commands: the settings hold one list for the whole team, not one for each role.';
const NETWORK = '- Network: nothing limits which addresses an agent reaches, neither the settings nor the instructions.';
const secrets = (files) => `- Files with secrets (${files}): the settings refuse them to the file tools of Claude Code and to file commands it recognizes, such as \`cat\`, in every copy of the project the team works in. Only the instructions keep an agent from reading them another way: through a script, a search of a whole folder or a tool of an MCP server.`;

const goCli = specOf('go-cli');
const headings = (lines) => lines.filter((line) => line.startsWith('#'));
const said = (given) => under(proposalLines(given), SECTION);

test('TC-role-rights-04 the description of go-cli names the rights the settings do not fully hold after the roles', () => {
  const names = headings(proposalLines({ spec: goCli }));

  assert.equal(names[names.indexOf(SECTION) - 1], '### The roles');
  assert.deepEqual(said({ spec: goCli }), [WRITE, CHANGE, MERGE, COMMANDS, NETWORK]);
});

test('TC-role-rights-04 the files with secrets are a sixth line', () => {
  assert.deepEqual(said({ spec: { ...goCli, secretFiles: ['.env', 'asp-back/cicd/.env'] } }), [WRITE, CHANGE, MERGE, COMMANDS, NETWORK, secrets('`.env` and `asp-back/cicd/.env`')]);
  assert.equal(said({ spec: { ...goCli, secretFiles: ['.env'] } }).at(-1), secrets('`.env`'));
});

test('TC-role-rights-04 the line on changing nothing names the testers and the server they have', () => {
  assert.equal(said({ spec: specOf('worked-example') })[1], '- Changing nothing: `test-designer`, `reviewer`, `qa-desktop` and `qa-mobile` have no tool that edits files, but a command they run, or a tool of `mcp__supabase`, can still change something.');
});

test('TC-role-rights-04 a tester the kit has no use for is not in the section', () => {
  const lines = said({ spec: RAW_VARIANTS.bot, profile: loopOn() });

  assert.equal(lines.length, 5);
  assert.deepEqual(lines.filter((line) => line.includes('qa-desktop')), []);
  assert.ok(said({ spec: RAW_VARIANTS.bot })[1].includes('`qa-desktop`'));
});

test('TC-role-rights-04 a role that only reads is in no line', () => {
  const lines = said({ spec: withTools(goCli, { docs: READING }) });

  assert.deepEqual(lines, [WRITE.replace('`core` and `docs` to their own folders', '`core` to its own folders'), CHANGE, MERGE, COMMANDS, NETWORK]);
});

test('a team whose roles only read is told that the fixer alone is kept to its files', () => {
  assert.equal(said({ spec: withTools(goCli, { core: READING, docs: READING }) })[0], '- Where an agent writes: only the instructions keep `fixer` to the files it is given. The settings do not stop it from changing another file.');
});

test('a file with secrets whose name would break the Markdown stays on one line in code marks', () => {
  assert.equal(said({ spec: { ...goCli, secretFiles: ['a`b\n\n## Next'] } }).at(-1), secrets('``a`b\\n\\n## Next``'));
});

test('TC-role-rights-05 a project that keeps its own settings is told what only the instructions hold', () => {
  assert.deepEqual(said({ spec: goCli, build: { kept: [SETTINGS] } }), [WRITE, CHANGE, MERGE_KEPT, NETWORK]);
});

const WITHOUT = [
  ['the description of an edit', () => editLines({ spec: secretSpec() })],
  ['no spec', () => proposalLines({ spec: undefined })],
  ['a target that enforces every right', () => proposalLines({ spec: secretSpec(), targets: [vault()] })],
];

for (const [label, linesOf] of WITHOUT) {
  test(`TC-role-rights-05 there is no such section: ${label}`, () => {
    assert.deepEqual(headings(linesOf()).filter((line) => line.includes('rights')), []);
  });
}
