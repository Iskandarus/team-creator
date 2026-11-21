import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { RUNS as GATE_RUNS, recordedRuns, stackWords } from '../../compare/gate.mjs';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { keptOf, readReference, stackWordsOf } from '../../compare/reference.mjs';
import { RUNS } from '../../live/runs/table.mjs';

const NEW_RUNS = ['agent-office-empty', 'secretgram-description', 'pdm-no-team', 'pdm-own-claude'];
const KEPT = ['CLAUDE.md', '.claude/skills/deploy-wiring/SKILL.md', '.github/workflows/claude.yml', '.github/workflows/claude-code-review.yml'];
const ACCEPTED = '2026-11-21';

const referenceOf = (name) => readReference(join(RUNS[name].folder, 'reference.json'), LINE_IDS);

test('TC-creator-scored-runs-03 every new run holds its facts and a reference that loads with the text of every line', () => {
  for (const name of NEW_RUNS) {
    const reference = referenceOf(name);
    for (const id of LINE_IDS) assert.ok(reference.lines[id].trim() !== '', `${name} ${id} has no text`);
    assert.ok(readFileSync(join(RUNS[name].folder, 'answers.md'), 'utf8').includes('## The go'), `${name} has no answers.md`);
  }
});

test('TC-creator-scored-runs-03 each reference names the repository, the commit and the owner acceptance of its run', () => {
  for (const name of NEW_RUNS) {
    const { source } = referenceOf(name);
    assert.equal(source.repository, RUNS[name].repository, name);
    assert.equal(source.commit, RUNS[name].commit, name);
    assert.ok(source.accepted.includes(ACCEPTED), `${name} is not marked accepted on ${ACCEPTED}`);
  }
});

test('TC-creator-scored-runs-03 the gate lists the four new runs as live only until they have a recorded attempt', () => {
  const listed = recordedRuns(GATE_RUNS);
  const recorded = (name) => ['spec.json', 'checklist.json'].every((file) => existsSync(join(RUNS[name].folder, file)));
  for (const name of NEW_RUNS) assert.deepEqual(listed.find((run) => run.name === name), { name, folder: RUNS[name].folder, scored: recorded(name) }, name);
});

test('TC-creator-scored-runs-03 the start row of the agent office is nothing, since its README holds only a title', () => {
  const { source } = referenceOf('agent-office-empty');
  assert.match(source.start, /^nothing/);
  assert.match(RUNS['agent-office-empty'].state, /README alone/);
});

test('TC-creator-scored-runs-05 each reference carries the stack words of its run, and the gate reads them', () => {
  for (const name of NEW_RUNS) {
    const reference = referenceOf(name);
    assert.deepEqual(stackWordsOf(reference), RUNS[name].forbidden, name);
    assert.deepEqual([...new Set(stackWords(name, reference))].sort(), [...RUNS[name].forbidden].sort(), name);
  }
});

test('TC-creator-scored-runs-05 the stack words are the lists of the case', () => {
  assert.deepEqual(stackWordsOf(referenceOf('agent-office-empty')), ['emulator', 'adb', 'Android', 'Supabase', 'pen.dev', 'TDLib']);
  assert.deepEqual(stackWordsOf(referenceOf('secretgram-description')), ['Supabase', 'pen.dev']);
  for (const name of ['pdm-no-team', 'pdm-own-claude']) assert.deepEqual(stackWordsOf(referenceOf(name)), ['Flutter', 'dart', 'ARB', 'emulator', 'adb', 'Supabase', 'pen.dev', 'TDLib']);
});

test('TC-creator-scored-runs-05 pdm-own-claude keeps the four files of the project and pdm-no-team keeps none', () => {
  assert.deepEqual(keptOf(referenceOf('pdm-own-claude')), KEPT);
  for (const name of ['agent-office-empty', 'secretgram-description', 'pdm-no-team']) assert.deepEqual(keptOf(referenceOf(name)), [], name);
});

test('every new reference holds its rules and first tasks as unscored notes', () => {
  for (const name of NEW_RUNS) {
    const { notes } = referenceOf(name);
    assert.ok(notes.rules.length > 0, `${name} has no rules`);
    assert.ok(notes.firstTasks.length > 0, `${name} has no first tasks`);
  }
});

test('the roles, testers and device check of each reference are those the owner accepted', () => {
  const folders = (name) => Object.fromEntries(Object.entries(referenceOf(name).roles.authors).map(([role, { folders: own, review }]) => [role, `${own.join(' ')} ${review}`]));
  assert.deepEqual(Object.keys(folders('agent-office-empty')), ['flutter', 'design', 'docs', 'ops']);
  assert.deepEqual(Object.keys(folders('secretgram-description')), ['flutter', 'docs', 'ops']);
  assert.deepEqual(Object.keys(folders('pdm-no-team')), ['backend', 'frontend', 'desktop', 'ops', 'docs']);
  assert.deepEqual(referenceOf('agent-office-empty').roles.testers, { 'qa-desktop': 'desktop' });
  assert.deepEqual(referenceOf('secretgram-description').roles.testers, { 'qa-desktop': 'desktop', 'qa-mobile': 'mobile' });
  assert.deepEqual(referenceOf('secretgram-description').roles.deviceCheck, { kind: 'emulator', serial: 'emulator-5554' });
  for (const name of ['agent-office-empty', 'pdm-no-team', 'pdm-own-claude']) assert.equal(referenceOf(name).roles.deviceCheck.kind, 'none', name);
});

test('the two pdm references differ only by the kept files and the notes that say so', () => {
  const plain = referenceOf('pdm-no-team');
  const own = referenceOf('pdm-own-claude');
  for (const key of ['lines', 'roles', 'tools', 'restrictions', 'cycle', 'board', 'checks', 'form', 'language', 'stack']) assert.deepEqual(own[key], plain[key], key);
});
