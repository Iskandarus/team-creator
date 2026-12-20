import { KEYS, describeProfile, forkProfile, lineOf, loopKit, loopProfile, runDescribe } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CLONE, git, removeTempFolders, tempFolder } from '../../support.mjs';
import { RELAY, SKILL, TEST_TAKE_LINE, forkKit } from '../kit-check/named-kit.mjs';
import { PINNED_TAG, answerOf, fakeKit, markModules, runCheck, swap } from '../kit-check/support.mjs';

after(removeTempFolders);

const USAGE = 'usage: node setup/kit-check/describe.mjs [--profile <file> | --from <source> --ref <tag>]\n';
const START_SKILL = 'kit/.claude/skills/autopilot/SKILL.md';
const BUG_TEMPLATE = 'kit/.github/ISSUE_TEMPLATE/bug.md';

const markerFile = () => join(tempFolder('kit-profile-marker-'), 'marker');

function assertPasses(run, answer) {
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: true, ...answer }));
  assert.deepEqual(run.left, []);
}

test('TC-kit-profile-01 the default kit at the pinned tag holds what its shipped profile names', () => {
  const marker = markerFile();
  const kit = fakeKit(PINNED_TAG, { change: (tree) => markModules(tree, 'kit/scripts/', marker) });
  const pinned = JSON.parse(readFileSync(join(CLONE, 'scripts', 'kit', 'kit.json'), 'utf8'));

  const run = runDescribe([], kit.url);

  assertPasses(run, {
    source: 'https://github.com/Iskandarus/autopilot-kit.git',
    pin: { tag: PINNED_TAG },
    commit: kit.commit,
    has: ['start', 'tasks', 'update', 'config', 'worktrees', 'formCheck', 'commitHooks', 'board', 'roadmap', 'ownerQuestions', 'testers', 'review', 'journal', 'cloudChecks', 'longRuns'],
    lacks: [],
    beyond: [],
  });
  assert.equal(existsSync(marker), false);
  const { source, pin } = answerOf(run);
  assert.deepEqual({ source, pin }, { source: pinned.source, pin: { tag: pinned.tag } });
});

test('TC-kit-profile-02 a kit that lacks optional capabilities passes naming them: a loop pinned by its commit', () => {
  const kit = loopKit();

  const run = describeProfile(loopProfile(kit));

  assertPasses(run, { source: kit.url, pin: { commit: kit.commit }, commit: kit.commit, has: ['start', 'tasks'], lacks: KEYS.slice(2), beyond: ['stop word'] });
});

test('TC-kit-profile-02 a kit that lacks optional capabilities passes naming them: the fork without relay.mjs, which the fitness check still fails', () => {
  const kit = forkKit((tree) => tree.remove(RELAY));
  const profile = forkProfile(kit);
  profile.capabilities.longRuns = 'lacks';

  const run = describeProfile(profile);
  const fitness = runCheck(['--from', kit.url, '--ref', 'v3']);

  assertPasses(run, { source: kit.url, pin: { tag: 'v3' }, commit: kit.commit, has: KEYS.slice(0, 13), lacks: ['cloudChecks', 'longRuns'], beyond: [] });
  assert.equal(fitness.status, 1, fitness.stdout + fitness.stderr);
  assert.deepEqual(answerOf(fitness).missing, ['scripts/autopilot/relay.mjs']);
});

const dropRelay = (tree) => tree.remove(RELAY);
const dropStartSkill = (tree) => tree.remove(START_SKILL);
const moveTestTake = (tree) => tree.edit(SKILL, (text) => `${swap(text, TEST_TAKE_LINE, '')}// test-take moved\n`);
const dropAll = (tree) => [dropRelay, dropStartSkill, moveTestTake, (kit) => kit.remove(BUG_TEMPLATE)].forEach((change) => change(tree));

const NOT_HELD = [
  ['relay.mjs deleted', dropRelay, ['longRuns: scripts/autopilot/relay.mjs']],
  ['the skill that starts the work deleted', dropStartSkill, ['start: .claude/skills/autopilot/SKILL.md']],
  ['a step left only in a comment', moveTestTake, ['testers: scripts/autopilot/skill.mjs: step test-take']],
  ['all of these and an issue template deleted', dropAll, ['install: .github/ISSUE_TEMPLATE/bug.md', 'start: .claude/skills/autopilot/SKILL.md', 'testers: scripts/autopilot/skill.mjs: step test-take', 'longRuns: scripts/autopilot/relay.mjs']],
];

for (const [name, change, missing] of NOT_HELD) {
  test(`TC-kit-profile-03 a profile that names what its kit does not hold fails and runs nothing: ${name}`, () => {
    const marker = markerFile();
    const kit = forkKit((tree) => {
      markModules(tree, 'kit/', marker);
      change(tree);
    });

    const run = describeProfile(forkProfile(kit));

    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.equal(run.stderr, '');
    assert.equal(run.stdout, lineOf({ ok: false, source: kit.url, pin: { tag: 'v3' }, commit: kit.commit, missing }));
    assert.equal(existsSync(marker), false);
    assert.deepEqual(run.left, []);
  });
}

test('TC-kit-profile-03 a profile that names what its kit does not hold fails and runs nothing: the loop committed as a symlink', () => {
  const kit = loopKit({ symlink: true });

  const run = describeProfile(loopProfile(kit, { beyond: undefined }));

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.equal(run.stderr, '');
  assert.equal(run.stdout, lineOf({ ok: false, source: kit.url, pin: { commit: kit.commit }, commit: kit.commit, missing: ['install: loop.sh', 'start: loop.sh'] }));
  assert.deepEqual(run.left, []);
});

test('a kit with no manifest is read at its tag, and what it has beyond is checked by its place', () => {
  const kit = loopKit();
  git(['tag', 'v1', kit.commit], kit.bare);
  const extra = (held) => ({ name: 'stop word', sentence: 'The loop ends at the stop word.', run: './loop.sh stop', held });

  const run = describeProfile(loopProfile(kit, { pin: { tag: 'v1' }, beyond: [extra('loop.sh: text stop'), extra('stop/'), extra('stop.sh: text ./loop.sh')] }));

  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.deepEqual(answerOf(run), { ok: false, source: kit.url, pin: { tag: 'v1' }, commit: kit.commit, missing: ['beyond[1]: stop/', 'beyond[2]: stop.sh'] });
  assert.deepEqual(run.left, []);
});

for (const args of [['--from', 'x'], ['--profile'], ['--profile', 'a.json', '--profile', 'b.json']]) {
  test(`the arguments ${args.join(' ')} print the usage and exit 2`, () => {
    const run = runDescribe(args);

    assert.deepEqual(run, { status: 2, stdout: '', stderr: USAGE, left: [] });
  });
}
