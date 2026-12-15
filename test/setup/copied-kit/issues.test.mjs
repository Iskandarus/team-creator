import { TITLES, TYPES } from './support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mergedTeam, specOn } from '../../build/described-kit/support.mjs';
import { removeTempFolders } from '../../support.mjs';
import { loopKit } from '../kit-profile/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';
import { ghCalls, lines, runSetup } from '../support.mjs';

after(removeTempFolders);

const IN_ISSUES = { tasks: { commands: [{ run: './loop.sh next', held: 'loop.sh' }], words: { task: 'issue' } } };

test('TC-copied-kit-setup-06 a kit that keeps its tasks in GitHub issues and has no board gets its issues in order, and no card and no roadmap row', async () => {
  const project = mergedTeam(specOn(loopKit(), { capabilities: IN_ISSUES }));
  const fake = namedSetup();

  const run = await runSetup(project.repo, fake.env);

  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(fake.model().issues.map(({ number, title, labels }) => [number, title, labels]), TITLES.map((title, index) => [index + 1, title, [TYPES[index]]]));
  const said = lines(run.stdout);
  const filed = TITLES.map((title, index) => `Filed issue ${index + 1}: ${title} (${TYPES[index]}).`);
  assert.equal(filed[0], 'Filed issue 1: Read a CSV file and print its rows (enhancement).');
  assert.deepEqual(said.filter((line) => line.startsWith('Filed issue ')), filed);
  const calls = ghCalls(fake.log);
  assert.deepEqual(calls.filter((call) => call.startsWith('project') || call.startsWith('api graphql')), [], calls.join('\n'));
  assert.deepEqual(said.filter((line) => line.includes('is on the board in Todo') || line.includes('roadmap row of issue') || line.includes('holds a row for issue')), [], run.stdout);
  assert.ok(said.includes('The kit has no board: the setup makes none.'), run.stdout);
});
