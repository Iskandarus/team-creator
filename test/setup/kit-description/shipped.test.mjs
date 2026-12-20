import { RULE, TAG, describeAt, withoutRule, withoutSteps } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { removeTempFolders, tempFolder } from '../../support.mjs';
import { OWNERS_SPELLINGS, RELAY } from '../kit-check/named-kit.mjs';
import { answerOf, fakeKit, markModules } from '../kit-check/support.mjs';
import { KEYS, lineOf } from '../kit-profile/support.mjs';

after(removeTempFolders);

const SKILL = 'scripts/autopilot/skill.mjs';
const START_SKILL = '.claude/skills/autopilot/SKILL.md';
const ARCHIVE = 'scripts/autopilot/run/decisions/archive.mjs';

/** The answer and the exit of the check on the pinned files changed by `change`, with no description, named by `source` or by their own address. */
function described(change, source) {
  const marker = join(tempFolder('kit-description-marker-'), 'marker');
  const kit = fakeKit(TAG, {
    change: (tree) => {
      change(tree);
      markModules(tree, 'kit/scripts/', marker);
    },
  });
  const run = describeAt(source ?? kit.url, TAG, kit.url);
  assert.equal(run.stderr, '');
  assert.equal(existsSync(marker), false);
  assert.deepEqual(run.left, []);
  return { kit, run, answer: answerOf(run) };
}

const withoutThree = (tree) => {
  tree.remove(RELAY);
  tree.remove(`kit/${ARCHIVE}`);
  withoutRule(tree);
};

test('TC-kit-description-05 a version without a description is described by the shipped one less what it lacks: three parts', () => {
  const { run, answer } = described(withoutThree);

  assert.equal(run.status, 0, run.stdout);
  assert.equal(answer.by, 'shipped');
  assert.deepEqual(answer.lacks, ['longRuns']);
  assert.deepEqual(answer.without, [`review: .claude/skills/autopilot/references/quality.md: text ${RULE}`, `journal: ${ARCHIVE}`, 'longRuns: scripts/autopilot/relay.mjs']);
});

for (const source of [undefined, OWNERS_SPELLINGS[0]]) {
  test(`TC-kit-description-05 a version without a description is described by the shipped one less what it lacks: all files, from ${source ?? 'a file address'}`, () => {
    const { kit, run } = described(() => {}, source);

    assert.equal(run.status, 0, run.stdout);
    assert.equal(run.stdout, lineOf({ ok: true, source: source ?? kit.url, pin: { tag: TAG }, commit: kit.commit, by: 'shipped', has: KEYS, lacks: [], beyond: [], settings: [], without: [] }));
  });
}

test('TC-kit-description-05 a version without a description is described by the shipped one less what it lacks: the steps of the tasks', () => {
  const { run, answer } = described(withoutSteps(['next', 'status', "'?ready'?"]));

  assert.equal(run.status, 1, run.stdout);
  assert.equal(answer.by, 'shipped');
  assert.deepEqual(answer.missing, ['next', 'status', 'ready'].map((step) => `tasks: ${SKILL}: step ${step}`));
});

test('a version whose start has no command left fails, with the file of its steps still there', () => {
  const { run, answer } = described((tree) => {
    tree.remove(`kit/${START_SKILL}`);
    withoutSteps(['start', 'baseline', 'begin', "'done-here'"])(tree);
  });

  assert.equal(run.status, 1, run.stdout);
  assert.equal(answer.by, 'shipped');
  assert.deepEqual(answer.missing, [`start: ${START_SKILL}`, ...['start', 'baseline', 'begin', 'done-here'].map((step) => `start: ${SKILL}: step ${step}`)]);
});

test('a kit with neither a description nor a manifest is named as one that holds none', () => {
  const { kit, run, answer } = described((tree) => tree.remove('autopilot-kit.json'));

  assert.equal(run.status, 1, run.stdout);
  assert.equal(answer.reason, `the tag ${TAG} of ${kit.url} holds no autopilot-kit.json`);
});

test('a seed the version lacks is dropped from what the install gives', () => {
  const { run, answer } = described((tree) => tree.remove('kit/.github/ISSUE_TEMPLATE/bug.md'));

  assert.equal(run.status, 0, run.stdout);
  assert.deepEqual(answer.without, ['install: .github/ISSUE_TEMPLATE/bug.md']);
});
