import { OF_ITS_OWN, VARIANTS, differing, documentsOf, profileWith, profileWithout, scanFiles, teamOn } from '../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withHooksFolder } from '../../../../build/spec/project/hooks-folder.mjs';
import { validSpec } from '../../../../build/spec/validate.mjs';
import { shippedProfile } from '../../../../setup/kit-check/profile/shipped.mjs';
import { validConfig } from '../../../../.kit/kit/scripts/autopilot/config/load.mjs';
import { withBoard } from '../../../../build/render/config.mjs';
import { specOf } from '../../../support.mjs';
import { NAMES } from '../names.mjs';
import { EVERY_PART, loop, profileOf } from '../own-words/support.mjs';

const CONFIG = 'autopilot.config.json';
const SETTINGS = '.claude/settings.json';
const TASK = '.github/ISSUE_TEMPLATE/task.md';
const PULL_REQUEST = '.github/pull_request_template.md';
const TEST_CASES = 'docs/workflow/test-cases.md';
const ISSUES = [TASK, '.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/config.yml'];
const ON_THE_LOOP = ['.claude/CLAUDE.md', ...['core', 'docs', 'fixer', 'reviewer', 'test-designer'].map((name) => `.claude/agents/${name}.md`), SETTINGS, PULL_REQUEST, 'CLAUDE.md', 'docs/workflow/autopilot.md', 'docs/workflow/team.md', TEST_CASES, 'docs/workflow/autopilot/failure-block.md'];
const DEFAULT_KIT = [/scripts\//, /skill\.mjs/, /autopilot\.config\.json/, /issue/i, /`ready`/];
const CASES_EXEMPTION = { rules: ['folder-size'], path: 'docs/cases/', reason: 'one file of test cases per task, kept together whatever their number' };

const SPEC = VARIANTS.bot;
const usual = teamOn(SPEC, shippedProfile());
const configIn = (team) => JSON.parse(team.get(CONFIG));
const allowedIn = (team) => JSON.parse(team.get(SETTINGS)).permissions.allow;
const outside = (team) => {
  const documents = documentsOf(team);
  return new Map([...team].filter(([path]) => !documents.has(path)));
};
const moved = (team) => differing(outside(team), outside(usual)).sort();
const lacking = (key) => teamOn(SPEC, profileWithout([key]));

/** Holds the configuration of `team` to the default one after `change`, both as the pinned loader reads them with board 1. */
function assertConfig(team, change) {
  const expected = configIn(usual);
  change(expected);
  assert.deepEqual(validConfig(withBoard(configIn(team), 1)), validConfig(withBoard(expected, 1)));
}

for (const [variant, spec] of Object.entries(VARIANTS)) {
  test(`TC-kit-own-files-01 a kit with the core alone gets its files and no other, and none names the default kit, channel ${variant}`, () => {
    const profile = loop();

    const team = teamOn(spec, profile);

    assert.deepEqual([...team.keys()].sort(), [...ON_THE_LOOP].sort());
    assert.deepEqual([...team].flatMap(([path, text]) => DEFAULT_KIT.filter((name) => name.test(text)).map((name) => `${path} ${name}`)), []);
    assert.deepEqual(Object.keys(NAMES).flatMap((key) => scanFiles(team, key, spec, profile)), []);
  });
}

test('TC-kit-own-files-02 a kit without a configuration file gets none, and the roadmap server stays', () => {
  const team = lacking('config');

  assert.deepEqual(moved(team), [CONFIG]);
  assert.ok(!team.has(CONFIG));
  assert.equal(team.get('.mcp.json'), usual.get('.mcp.json'));
});

test('TC-kit-own-files-02 a kit without commit hooks gets no hooks path and no commit message check in the settings', () => {
  const team = lacking('commitHooks');

  assert.deepEqual(moved(team), [SETTINGS, CONFIG]);
  assert.ok(!('hooksPath' in configIn(team)));
  assertConfig(team, (config) => delete config.hooksPath);
  assert.deepEqual(allowedIn(team), allowedIn(usual).filter((entry) => !entry.includes('check-commit-messages.mjs')));
});

test('TC-kit-own-files-02 a kit without testers has none in its configuration, nor among its agents', () => {
  const team = lacking('testers');

  assert.deepEqual(moved(team), [CONFIG, TEST_CASES]);
  assert.ok(!('testers' in configIn(team)));
  assert.deepEqual(Object.keys(configIn(team).agents), ['test-designer', 'fixer']);
  assertConfig(team, (config) => {
    delete config.testers;
    delete config.agents['qa-desktop'];
  });
});

test('TC-kit-own-files-02 a kit without a roadmap gets no roadmap server, and its task template names none', () => {
  const team = lacking('roadmap');

  assert.deepEqual(moved(team), [TASK, '.mcp.json']);
  assert.ok(!team.has('.mcp.json'));
  assert.equal(team.get(TASK), usual.get(TASK).replace(' for the roadmap', ''));
  assert.equal(team.get(TASK).split('\n')[2], 'about: A piece of work');
});

test('TC-kit-own-files-02 a kit that asks the owner nothing gets no roadmap server, and its configuration keeps the service', () => {
  const team = lacking('ownerQuestions');

  assert.deepEqual(moved(team), ['.mcp.json']);
  assert.deepEqual(configIn(team).service, SPEC.service);
});

test('TC-kit-own-files-02 a kit whose tasks are in a file gets one more exemption and no issue template', () => {
  const team = teamOn(SPEC, profileWith({ capabilities: { tasks: { files: ['tasks.md'] } } }));

  assert.deepEqual(moved(team), [...ISSUES, PULL_REQUEST, CONFIG, TEST_CASES].sort());
  assert.deepEqual(ISSUES.filter((path) => team.has(path)), []);
  const before = configIn(usual).form.exemptions;
  const now = configIn(team).form.exemptions;
  assert.equal(now.length, before.length + 1);
  assert.deepEqual(now.filter((entry) => !before.some((other) => other.path === entry.path)), [CASES_EXEMPTION]);
  assertConfig(team, (config) => config.form.exemptions.splice(-1, 0, CASES_EXEMPTION));
});

test('TC-kit-own-files-02 a capability only the documents speak of changes no other file when the kit lacks it', () => {
  for (const key of ['worktrees', 'board', 'review', 'journal', 'longRuns', 'update']) assert.deepEqual(moved(lacking(key)), [], key);
});

test('a kit with a configuration file, a roadmap or questions of its own gets none of the default ones', () => {
  const own = (key) => teamOn(SPEC, profileWith({ capabilities: { [key]: OF_ITS_OWN } }));

  assert.ok(!own('config').has(CONFIG));
  assert.deepEqual(['roadmap', 'ownerQuestions'].filter((key) => own(key).has('.mcp.json')), []);
});

test('the configuration of a kit with a form check of its own runs that check when the team may run it as written', () => {
  const checkOn = (formCheck) => configIn(teamOn(SPEC, profileWith({ capabilities: { formCheck } }))).checks.form;

  assert.deepEqual(checkOn(EVERY_PART.formCheck), { name: 'kit-form-check', run: ['./kit', 'verify'] });
  assert.deepEqual(checkOn({ commands: [{ run: './kit verify | sh', held: 'kit' }] }), configIn(usual).checks.form);
});

test('the configuration of a kit without testers names no step for a tester folder and no path for a tester', () => {
  const spec = specOf('go-cli');
  const tested = validSpec({ ...spec, testCases: { ...spec.testCases, desktopPaths: ['cmd/'] }, qa: { desktop: [{ folder: '.', run: ['go', 'build', './...'], missing: 'bin/' }] } });

  const config = configIn(teamOn(tested, profileWithout(['testers'])));

  assert.ok('qa' in configIn(teamOn(tested, shippedProfile())));
  assert.deepEqual([config.qa, config.testCases], [undefined, spec.testCases]);
});

test('the hooks folder goes to the role of scripts/ only on a kit that ships that folder', () => {
  const raw = { roles: { ops: { folders: ['scripts/'] } } };

  assert.equal(withHooksFolder(raw, shippedProfile()).role, 'ops');
  for (const profile of [loop(), profileOf({ commitHooks: EVERY_PART.commitHooks })]) assert.deepEqual(withHooksFolder(raw, profile), { spec: raw, role: null });
});
