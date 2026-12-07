import { PINNED_TAG, answerOf, contractRows, fakeKit, markModules, runCheck, swap } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, test } from 'node:test';
import { removeTempFolders, tempFolder } from '../../support.mjs';

after(removeTempFolders);

const USAGE = 'usage: node setup/kit-check/check.mjs --from <source> --ref <tag>';
const SKILL = 'kit/scripts/autopilot/skill.mjs';
const RELAY = 'kit/scripts/autopilot/relay.mjs';
const LOADER = 'kit/scripts/autopilot/config/load.mjs';
const INSTALLER = 'kit/scripts/autopilot/kit/kit.mjs';
const TEST_CASES = 'kit/docs/workflow/test-cases.md';
const ANALYZE_SKILL = 'kit/.claude/skills/analyze-autopilot/';
const TEST_TAKE_LINE = /^ {2}'test-take': .*\r?\n/m;
const LEVELS_LINE = /^ {2}- A project that tests on devices adds its device levels.*\r?\n/m;
const SEED_LINE = /^This file is a seed of the autopilot kit: .*$/m;

let fit;
const fitKit = () => (fit ??= fakeKit(PINNED_TAG));

const lineOf = (value) => `${JSON.stringify(value)}\n`;

const LAYOUTS = [
  ['the pinned layout under kit/', null],
  ['the same files under src/ with root src/', (kit) => {
    kit.move('kit/', 'src/');
    kit.editManifest((manifest) => ({ ...manifest, root: 'src/' }));
  }],
  ['the files at the top with no root', (kit) => {
    kit.move('kit/', '');
    kit.editManifest(({ root, ...manifest }) => manifest);
  }],
];

for (const [name, change] of LAYOUTS) {
  test(`TC-kit-fitness-check-01 a fit kit passes with its commit: ${name}`, () => {
    const source = change ? fakeKit(PINNED_TAG, { change }) : fitKit();

    const run = runCheck(['--from', source.url, '--ref', PINNED_TAG]);

    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.equal(run.stdout, lineOf({ ok: true, source: source.url, ref: PINNED_TAG, commit: source.commit }));
    assert.equal(run.stderr, '');
    assert.deepEqual(run.left, []);
  });
}

const BROKEN = [
  ['autopilot-kit.json deleted', { change: (kit) => kit.remove('autopilot-kit.json') }, ['autopilot-kit.json']],
  ['the manifest files emptied', { change: (kit) => kit.editManifest((manifest) => ({ ...manifest, files: [] })) }, ['autopilot-kit.json: files must be a list of paths']],
  ['the analyze skill excluded while it stays in the tree', { change: (kit) => kit.editManifest((manifest) => ({ ...manifest, exclude: [...manifest.exclude, '.claude/skills/analyze-autopilot/'] })) }, ['.claude/skills/analyze-autopilot/SKILL.md']],
  ['relay.mjs deleted', { change: (kit) => kit.remove(RELAY) }, ['scripts/autopilot/relay.mjs']],
  ['validConfig renamed, its old declaration left in a comment', { change: (kit) => kit.edit(LOADER, (text) => swap(text, 'export function validConfig(raw)', '// export function validConfig(raw)\nexport function checkConfig(raw)')) }, ['scripts/autopilot/config/load.mjs: export validConfig']],
  ['every update literal of kit.mjs renamed to refresh', { change: (kit) => kit.edit(INSTALLER, (text) => swap(text, "'update'", "'refresh'")) }, ['scripts/autopilot/kit/kit.mjs: command update']],
  ['the test-take step deleted and named in a comment', { change: (kit) => kit.edit(SKILL, (text) => swap(swap(text, TEST_TAKE_LINE, ''), 'export const steps', '// test-take moved\nexport const steps')) }, ['scripts/autopilot/skill.mjs: step test-take']],
  ['the shorthand step begin deleted', { change: (kit) => kit.edit(SKILL, (text) => swap(text, /^ {2}begin,\r?\n/m, '')) }, ['scripts/autopilot/skill.mjs: step begin']],
  ['the seed line of test-cases.md reworded', { change: (kit) => kit.edit(TEST_CASES, (text) => swap(text, SEED_LINE, 'This file came with the kit.')) }, ['docs/workflow/test-cases.md: the line of the seed']],
  ['the bug issue template deleted', { change: (kit) => kit.remove('kit/.github/ISSUE_TEMPLATE/bug.md') }, ['.github/ISSUE_TEMPLATE/bug.md']],
  ['relay.mjs committed as a symlink', { change: (kit) => kit.symlink(RELAY, 'skill.mjs') }, ['the kit ships scripts/autopilot/relay.mjs as a symlink, not as a regular file']],
];

for (const [name, options, missing] of BROKEN) {
  test(`TC-kit-fitness-check-03 a kit missing one item fails naming it: ${name}`, () => {
    const source = fakeKit('v1', options);

    const run = runCheck(['--from', source.url, '--ref', 'v1']);

    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.deepEqual(answerOf(run), { ok: false, source: source.url, ref: 'v1', missing });
    assert.equal(run.stderr, '');
    assert.deepEqual(run.left, []);
  });
}

test('TC-kit-fitness-check-04 a kit missing four items names all four in the order of the contract document', () => {
  const four = ['scripts/autopilot/relay.mjs', 'scripts/autopilot/skill.mjs: step test-take', '.claude/skills/analyze-autopilot/SKILL.md', 'docs/workflow/test-cases.md: the line of the device levels'];
  const source = fakeKit('v1', {
    change: (kit) => {
      kit.remove(RELAY);
      kit.edit(SKILL, (text) => swap(text, TEST_TAKE_LINE, ''));
      kit.remove(ANALYZE_SKILL);
      kit.edit(TEST_CASES, (text) => swap(text, LEVELS_LINE, ''));
    },
  });

  const run = runCheck(['--from', source.url, '--ref', 'v1']);

  assert.equal(run.status, 1, run.stdout + run.stderr);
  const answer = answerOf(run);
  assert.deepEqual(answer, { ok: false, source: source.url, ref: 'v1', missing: contractRows().map((row) => row.item).filter((item) => four.includes(item)) });
  assert.equal(answer.missing.length, 4);
  assert.deepEqual(run.left, []);
});

const MARKED = [
  ['otherwise unchanged', () => {}, 0, { ok: true }],
  ['relay.mjs also deleted', (kit) => kit.remove(RELAY), 1, { ok: false, missing: ['scripts/autopilot/relay.mjs'] }],
];

for (const [name, change, status, expected] of MARKED) {
  test(`TC-kit-fitness-check-05 the check never runs the kit's modules: ${name}`, () => {
    const marker = join(tempFolder('kit-check-marker-'), 'marker');
    const source = fakeKit('v1', {
      change: (kit) => {
        markModules(kit, 'kit/scripts/', marker);
        change(kit);
      },
    });

    const run = runCheck(['--from', source.url, '--ref', 'v1']);

    assert.equal(existsSync(marker), false);
    assert.notEqual(run.status, 7);
    assert.equal(run.status, status, run.stdout + run.stderr);
    assert.deepEqual(run.left, []);
    const answer = answerOf(run);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(answer[key], value);
  });
}

const UNREADABLE = [
  ['a source that does not exist', () => pathToFileURL(join(tempFolder('kit-check-none-'), 'missing.git')).href, 'v1', (url) => `the source ${url} does not exist or cannot be read`],
  ['a tag the fit source does not have', () => fitKit().url, 'v99', (url) => `the tag v99 does not exist in ${url}`],
  ['a branch of the fit source', () => fitKit().url, 'main', (url) => `the tag main does not exist in ${url}`],
  ['a ref that is not a tag name', () => fitKit().url, '../v6', () => '../v6 is not a tag name'],
];

for (const [name, sourceOf, ref, reasonOf] of UNREADABLE) {
  test(`TC-kit-fitness-check-06 an unreadable source or tag fails in one line naming them: ${name}`, () => {
    const url = sourceOf();

    const run = runCheck(['--from', url, '--ref', ref]);

    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.equal(run.stderr, '');
    assert.equal(run.stdout, lineOf({ ok: false, source: url, ref, reason: reasonOf(url) }));
    assert.deepEqual(run.left, []);
  });
}

test('TC-kit-fitness-check-06 with no --ref the check prints its usage and exits 2', () => {
  const run = runCheck(['--from', fitKit().url]);

  assert.equal(run.status, 2);
  assert.equal(run.stdout, '');
  assert.equal(run.stderr, `${USAGE}\n`);
  assert.deepEqual(run.left, []);
});
