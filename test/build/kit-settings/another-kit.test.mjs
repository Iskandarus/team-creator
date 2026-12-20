import { removeTempFolders, sectionOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { specKit } from '../../../build/spec/kit/kit.mjs';
import { besideKept, notInForce } from '../../../build/spec/settings.mjs';
import { forkKit } from '../../setup/kit-check/named-kit.mjs';
import { PINNED_TAG, swap } from '../../setup/kit-check/support.mjs';
import { absentKit, forkSpec, specOn } from '../described-kit/support.mjs';
import { CONFIG, OWNERS_KIT, TEAM, chosenIn, proposedTeam, specWith } from './support.mjs';

after(removeTempFolders);

const RULES = 'kit/scripts/autopilot/config/rules.mjs';
const THREE = { tasks: { atOnce: 3 } };
const RESET = 'reset` goes back to `tasks.atOnce` of `autopilot.config.json`';
const IN_FILE = '- Tasks at once: at most 3 (`tasks.atOnce` of `autopilot.config.json`). A number set later with `tasks-at-once` wins until its `reset`.';

const fiveAtOnce = () => forkKit((tree) => tree.edit(RULES, (text) => swap(text, /DEFAULT_AT_ONCE = \d+/, 'DEFAULT_AT_ONCE = 5')));
const parallel = (texts) => sectionOf(texts.get(TEAM), 'Worktrees and parallel work');

for (const [name, specOf] of [['(a) a fork', (kit) => specWith({ kit: { source: kit.url, ref: 'v3' } })], ['(b) a described kit', forkSpec]]) {
  test(`TC-tasks-at-once-07 ${name} with a number of its own gets the answer of 3 written`, () => {
    const { texts, body } = proposedTeam({ ...specOf(fiveAtOnce()), ...THREE });

    assert.deepEqual(JSON.parse(texts.get(CONFIG)).tasks, { atOnce: 3 });
    assert.deepEqual(chosenIn(body), [IN_FILE]);
    const section = parallel(texts);
    assert.ok(section.includes('at most 3 authors'), section);
    assert.ok(section.includes(`${RESET}.`), section);
    assert.ok(!section.includes('when the file names none'), section);
  });
}

test('TC-tasks-at-once-07 (a) a no to the one command is written for a fork', () => {
  const { url } = fiveAtOnce();
  const { texts, body } = proposedTeam(specWith({ kit: { source: url, ref: 'v3' }, liftedBans: [] }));

  assert.deepEqual(JSON.parse(texts.get(CONFIG)).liftedBans, []);
  assert.deepEqual(chosenIn(body), ['- `gh api` in the sessions of the autopilot: closed (`liftedBans` of `autopilot.config.json`).']);
});

test('TC-tasks-at-once-07 the pinned kit named by its own tag keeps its standard answers out of the configuration', () => {
  const answers = { ...THREE, liftedBans: [] };
  const named = proposedTeam(specWith({ kit: { source: OWNERS_KIT, ref: PINNED_TAG }, ...answers }));
  const unnamed = proposedTeam(specWith(answers));

  assert.equal(named.texts.get(CONFIG), unnamed.texts.get(CONFIG));
  assert.equal(named.texts.get(TEAM), unnamed.texts.get(TEAM));
  assert.deepEqual(chosenIn(named.body), chosenIn(unnamed.body));
  const config = JSON.parse(named.texts.get(CONFIG));
  assert.deepEqual(['tasks' in config, 'liftedBans' in config], [false, false]);
  assert.ok(parallel(named.texts).includes(`${RESET}, 3 when the file names none.`));
});

test('a kept configuration that names no number holds no answer on a kit other than the pinned one', () => {
  const chosen = { 'tasks.atOnce': 3, liftedBans: [] };
  const named = { 'tasks.atOnce': 3, liftedBans: ['gh api'] };

  assert.deepEqual(notInForce(chosen, '{}', null), []);
  assert.deepEqual(notInForce(chosen, '{}', { source: 'file:///a-fork.git', ref: PINNED_TAG }), Object.keys(chosen));
  assert.deepEqual(notInForce(named, '{"tasks":{"atOnce":3},"liftedBans":["gh api","gh api"]}', { source: 'file:///a-fork.git', ref: PINNED_TAG }), []);
});

test('a kept configuration opens the command only on a kit whose profile lets it have the setting', () => {
  const text = '{"liftedBans":["gh api"]}';
  const kit = { url: 'file:///a-fork.git' };
  const on = (spec) => besideKept({ settings: {}, kit: specKit(spec.kit) }, text);

  assert.deepEqual(on(forkSpec(kit)), { commandLeftOpen: true });
  assert.deepEqual(on(forkSpec(kit, { longRuns: 'lacks' })), {});
  assert.deepEqual(on(specOn(absentKit())), {});
});
