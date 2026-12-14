import { VARIANTS, profileWith, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamFiles } from '../../../../build/render/files.mjs';
import { pinnedSeed } from '../../../../build/render/kit/seeds.mjs';
import { SpecError } from '../../../../build/spec/fields.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { specOf } from '../../../support.mjs';
import { EVERY_PART, loop, otherKit } from '../own-words/support.mjs';

const TEST_CASES = 'docs/workflow/test-cases.md';
const PULL_REQUEST = '.github/pull_request_template.md';
const ISSUES = ['.github/ISSUE_TEMPLATE/task.md', '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];
const IN_A_FILE = [
  "written into `docs/cases/<slug>.md` on the task's branch before the work",
  'proposes the cases for a task that has none, reading the task, the code',
  'writes the slug and the cases into `docs/cases/<slug>.md` before the work starts',
  'The file has a `## Test cases` section',
  'The slug is the second half of the branch name `<role>/<slug>` and the name of the file. It holds no task number.',
  'in the order they appear in the file',
  'written beside the case in the file',
  'is added to the file; its test',
];
const LEAD_CHECKS = '- The Lead checks that every `unit` and `integration` case has a test with its ID in the name before it asks the owner to merge.';
const LEAD_TICKS = 'The Lead ticks each item before it asks the owner to merge.';

const inIssues = () => otherKit({ tasks: { ...EVERY_PART.tasks, words: { task: 'issue', done: 'shipped' } } });
const withoutSeeds = (profile) => ({ ...profile, install: { ...profile.install, seeds: [] } });

test('TC-kit-own-files-05 the test cases of a kit that keeps its tasks in a file are said to be in a file, and the Lead ticks the list itself', () => {
  const team = teamOn(VARIANTS.bot, loop());
  const cases = team.get(TEST_CASES);

  assert.deepEqual(IN_A_FILE.filter((sentence) => !cases.includes(sentence)), []);
  assert.ok(!/issue/i.test(cases));
  assert.ok(cases.split('\n').includes(LEAD_CHECKS));
  assert.equal(team.get(PULL_REQUEST).split('\n')[20], LEAD_TICKS);
});

test('TC-kit-own-files-05 a kit of other commands whose tasks are GitHub issues gets the issue templates and no word of ready', () => {
  const team = teamOn(VARIANTS.bot, inIssues());
  const cases = team.get(TEST_CASES);

  assert.deepEqual(ISSUES.filter((path) => !team.has(path)), []);
  assert.ok(cases.includes('written into the issue before the work'));
  assert.ok(!/\bready\b/.test(cases));
  assert.ok(cases.split('\n').find((line) => line.startsWith('  - `device-desktop`')).endsWith("It needs no test: the tester's report is its evidence."));
  assert.equal(team.get(PULL_REQUEST).split('\n')[20], LEAD_TICKS);
});

test("TC-kit-own-files-05 the creator's own version of the format is byte for byte the one made from the seed of the default kit", () => {
  for (const spec of [VARIANTS.bot, validSpec(specOf('go-cli'))]) assert.equal(teamOn(spec, withoutSeeds(shippedProfile())).get(TEST_CASES), teamOn(spec, shippedProfile()).get(TEST_CASES));
});

test("the seeds are the kit's own only when it names them, puts them in the project and works as the default kit does", () => {
  const seed = (path) => `${pinnedSeed(path)}\nFrom the kit.\n`;
  const fromKit = (profile) => [...teamFiles(VARIANTS.bot, { profile, seed })].filter(([, text]) => text.endsWith('\nFrom the kit.\n')).map(([path]) => path).sort();
  const shipped = shippedProfile();
  const [one] = shipped.install.seeds;

  assert.deepEqual(fromKit(shipped), [...ISSUES, PULL_REQUEST, TEST_CASES].sort());
  assert.deepEqual(fromKit({ ...shipped, install: { ...shipped.install, seeds: [one] } }), [one.path]);
  assert.deepEqual(fromKit({ ...shipped, install: { ...shipped.install, way: 'command', run: './install.sh' } }), []);
  assert.deepEqual(fromKit(profileWith({ capabilities: { tasks: { files: ['tasks.md'] } } })), []);
  assert.deepEqual(fromKit({ ...inIssues(), install: shipped.install }), []);
});

test('a seed that lost a line the build fills in is refused in one line', () => {
  const seed = (path) => pinnedSeed(path).replace(/^This file is a seed .*$/m, '');

  assert.throws(() => teamFiles(VARIANTS.bot, { seed }), (error) => error instanceof SpecError && error.message === 'kit docs/workflow/test-cases.md: the line of the device levels or of the seed has moved, and nothing was written.');
});
