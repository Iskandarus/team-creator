import { emptyRepo, removeTempFolders, runBuild } from '../support.mjs';
import { BROWSER_URL, browserSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

after(removeTempFolders);

const BUILD = ['Start the server build with npm run dev', 'Open the address of the device check'];
let repo;

before(() => {
  repo = emptyRepo();
  const result = runBuild(browserSpec({ browser: { build: BUILD } }), repo);
  assert.equal(result.status, 0, result.stderr);
});

const read = (path) => readFileSync(join(repo, path), 'utf8');

test('TC-browser-tester-05 the browser tester takes its group, opens the device check url, builds by its own steps and ends with its verdict', () => {
  const agent = read('.claude/agents/qa-browser.md');

  for (const expected of ['test-take browser', '`browser` group', BROWSER_URL, `1. ${BUILD[0]}`, 'QA browser: passed']) assert.ok(agent.includes(expected), expected);
  for (const name of ['qa-browser', 'qa-desktop']) {
    const text = read(`.claude/agents/${name}.md`).toLowerCase();
    for (const word of ['emulator', 'serial']) assert.ok(!text.includes(word), `${name} names ${word}`);
  }
});

test('TC-browser-tester-05 the testers doc and the test cases doc list the browser tester with its level', () => {
  const testers = read('docs/workflow/autopilot/testers.md');
  const cases = read('docs/workflow/test-cases.md').split('\n');

  assert.ok(testers.includes('| `qa-browser` | `browser` | `device-web` | '), testers);
  assert.ok(cases.some((line) => line.trimStart().startsWith('- `device-web`: checked by `qa-browser`')), cases.join('\n'));
});
