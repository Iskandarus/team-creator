import { builtConfig, emptyRepo, git, removeTempFolders, runBuild, specOf } from '../support.mjs';
import { BROWSER_CHECK, BROWSER_URL, QA_STEP, browserSpec, pdmSpec } from './support.mjs';
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { useConfig } from '../../.kit/kit/scripts/autopilot/config/active.mjs';
import { ConfigError, validConfig } from '../../.kit/kit/scripts/autopilot/config/load.mjs';
import { qaGroups } from '../../.kit/kit/scripts/autopilot/parallel/testing/groups.mjs';
import { BOARD_TO_COME, configOf, withBoard } from '../../build/render/config.mjs';
import { SpecError } from '../../build/spec/fields.mjs';
import { validSpec } from '../../build/spec/validate.mjs';

after(removeTempFolders);
afterEach(() => useConfig(null));

const agentsOf = (testers) => Object.fromEntries(Object.entries(testers).map(([group, { agent }]) => [group, agent]));

for (const { example, desktop, testers } of [
  { example: 'a', desktop: true, testers: { desktop: 'qa-desktop', browser: 'qa-browser' } },
  { example: 'b', desktop: false, testers: { browser: 'qa-browser' } },
]) {
  test(`TC-browser-tester-01 (${example}) a spec with ${desktop ? 'a desktop and a browser tester' : 'a browser tester alone'} builds and the kit loads its testers, device check and browser QA steps`, () => {
    const repo = emptyRepo();
    const result = runBuild(browserSpec({ desktop }), repo);

    assert.equal(result.status, 0, result.stderr);
    const config = builtConfig(repo);
    assert.deepEqual(agentsOf(config.testers), testers);
    assert.deepEqual(Object.keys(config.testers), Object.keys(testers));
    assert.deepEqual(config.deviceCheck, { kind: 'browser', url: BROWSER_URL });
    assert.deepEqual(config.qa.browser, [QA_STEP]);
    assert.equal('qa-browser' in config.agents, true);
    assert.equal('qa-desktop' in config.agents, desktop);
    assert.equal('qa-both' in config.agents, false);
  });
}

const DEVICE_FAULTS = [
  { label: 'with no url', deviceCheck: { kind: 'browser' }, field: 'deviceCheck.url' },
  { label: 'with an empty url', deviceCheck: { kind: 'browser', url: '' }, field: 'deviceCheck.url' },
  { label: 'with a url that has no scheme', deviceCheck: { kind: 'browser', url: 'localhost:5173' }, field: 'deviceCheck.url' },
  { label: 'with a url that is not http', deviceCheck: { kind: 'browser', url: 'ftp://example.test/' }, field: 'deviceCheck.url' },
  { label: 'with a url on the kind none', deviceCheck: { kind: 'none', url: BROWSER_URL }, field: 'deviceCheck.url' },
  { label: 'with a serial on the kind browser', deviceCheck: { ...BROWSER_CHECK, serial: 'emulator-5554' }, field: 'deviceCheck.serial' },
  { label: 'with a browser tester on the kind none', deviceCheck: { kind: 'none' }, field: 'testers.qa-browser.group', problem: 'browser needs deviceCheck.kind browser' },
];

for (const { label, deviceCheck, field, problem } of DEVICE_FAULTS) {
  test(`TC-browser-tester-02 refuses a browser device check ${label}, naming ${field}`, () => {
    const repo = emptyRepo();
    const result = runBuild(browserSpec({ deviceCheck }), repo);

    assert.equal(result.status, 1, result.stdout);
    assert.ok(result.stderr.includes(field), result.stderr);
    if (problem) assert.ok(result.stderr.includes(problem), result.stderr);
    assert.ok(!result.stderr.includes('refused by the kit'), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

function renamedRole(spec, from, to) {
  const roles = Object.fromEntries(Object.entries(spec.roles).map(([name, role]) => [name === from ? to : name, role]));
  return { ...spec, roles };
}

for (const { name, label, spec } of [
  { name: 'desktop', label: 'beside qa-desktop', spec: () => renamedRole(pdmSpec(), 'shell', 'desktop') },
  { name: 'browser', label: 'beside qa-browser', spec: () => renamedRole(browserSpec(), 'shell', 'browser') },
  { name: 'mobile', label: 'in a spec with no testers', spec: () => renamedRole(specOf('go-cli'), 'core', 'mobile') },
]) {
  test(`TC-browser-tester-03 refuses a role named ${name} ${label}, naming roles.${name}`, () => {
    const repo = emptyRepo();
    const result = runBuild(spec(), repo);

    assert.equal(result.status, 1, result.stdout);
    assert.ok(result.stderr.includes(`roles.${name}`), result.stderr);
    assert.ok(!result.stderr.includes('is also a role'), result.stderr);
    assert.ok(!result.stderr.includes('refused by the kit'), result.stderr);
    assert.equal(git(['status', '--porcelain'], repo), '');
  });
}

const listIn = (message, before) => new Set(message.slice(message.indexOf(before) + before.length).replace(/\.$/, '').split(/, | or /));

function refusal(attempt, kind) {
  try {
    attempt();
  } catch (error) {
    if (error instanceof kind) return error.message;
    throw error;
  }
  assert.fail('nothing was refused');
}

const kitRaw = () => withBoard(configOf(validSpec(browserSpec())).raw, BOARD_TO_COME);

test('TC-browser-tester-04 (a) the device check kinds the spec takes are the ones the kit names when it refuses an unknown kind', () => {
  const kit = listIn(refusal(() => validConfig({ ...kitRaw(), deviceCheck: { kind: 'tablet' } }), ConfigError), 'must be ');
  const creator = listIn(refusal(() => validSpec({ ...browserSpec(), deviceCheck: { kind: 'tablet' } }), SpecError), 'must be one of ');

  assert.deepEqual(kit, new Set(['emulator', 'browser', 'none']));
  assert.deepEqual(creator, kit);
});

test('TC-browser-tester-04 (b) the tester groups the spec takes are the kit\'s qaGroups with a desktop and a browser tester', () => {
  const spec = browserSpec();
  const creator = [...listIn(refusal(() => validSpec({ ...spec, testers: { 'qa-browser': { ...spec.testers['qa-browser'], group: 'tablet' } } }), SpecError), 'must be one of ')];
  useConfig(validConfig(kitRaw()));

  assert.deepEqual(qaGroups(), ['desktop', 'mobile', 'browser']);
  assert.deepEqual(creator, qaGroups());
});

test('TC-browser-tester-04 (c) the kit takes QA steps for each group the spec takes', () => {
  const spec = browserSpec();
  const groups = [...listIn(refusal(() => validSpec({ ...spec, testers: { 'qa-browser': { ...spec.testers['qa-browser'], group: 'tablet' } } }), SpecError), 'must be one of ')];

  assert.deepEqual(groups, ['desktop', 'mobile', 'browser']);
  for (const group of groups) assert.deepEqual(validConfig({ ...kitRaw(), qa: { [group]: [] } }).qa, { [group]: [] }, group);
});
