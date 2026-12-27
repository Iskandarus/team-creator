import '../../support.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answersOf } from '../../../build/render/rights/held.mjs';
import { claudeCode } from '../../../build/render/targets/claude-code.mjs';
import { AUTHORS_TOOLS, READING, probed, secretSpec } from './support.mjs';

const answersIn = (raw) => Object.fromEntries(probed(raw).map((agent) => [agent.name, answersOf(claudeCode, agent)]));

const PARTLY = { run: 'partly', merge: 'partly', 'push-main': 'partly', 'force-push': 'partly', 'read-secret': 'partly' };
const ENFORCED = { run: 'enforced', merge: 'enforced', 'push-main': 'enforced', 'force-push': 'enforced', 'read-secret': 'partly' };

test('TC-role-rights-02 Claude Code answers for each right that limits an agent', () => {
  const { run, ...ofTester } = PARTLY;

  assert.deepEqual(answersIn(secretSpec({ docs: READING })), {
    core: { write: 'stated', ...PARTLY },
    docs: { change: 'enforced', ...ENFORCED },
    'test-designer': { change: 'partly', ...PARTLY },
    reviewer: { change: 'partly', ...PARTLY },
    fixer: { write: 'stated', ...PARTLY },
    'qa-desktop': { change: 'partly', ...ofTester },
  });
});

test('TC-role-rights-02 a role that only reads and has a server is held only partly', () => {
  assert.deepEqual(answersIn(secretSpec({ docs: [...READING, 'mcp__supabase'] })).docs, { change: 'partly', ...PARTLY });
});

test('a role with Bash and no tool that edits is held only partly', () => {
  assert.deepEqual(answersIn(secretSpec({ docs: [...READING, 'Bash'] })).docs, { change: 'partly', ...PARTLY });
});

test('a target that says nothing, or a word that is no answer, holds nothing', () => {
  const [core] = probed(secretSpec({ core: AUTHORS_TOOLS }));
  const none = { write: 'none', run: 'none', merge: 'none', 'push-main': 'none', 'force-push': 'none', 'read-secret': 'none' };

  assert.deepEqual(answersOf({ name: 'silent' }, core), none);
  assert.deepEqual(answersOf({ name: 'wrong', rights: { answers: () => ({ merge: 'yes', run: true }) } }, core), none);
});
