import { removeTempFolders } from '../support.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { LINE_IDS } from '../../compare/lines/index.mjs';
import { scoreOf } from '../../compare/score.mjs';
import { caseSpec, checklistFile, editOnBranch, linesOf, referenceFixture, renderedTeam, runScore, scoreArgs, unresolvedIn } from './support.mjs';

after(removeTempFolders);

let reference;
let team;
let printed;

before(() => {
  reference = referenceFixture();
  team = renderedTeam(caseSpec());
  printed = runScore(scoreArgs(reference, team));
});

const lineOf = (stdout, id) => linesOf(stdout).find((line) => line.id === id);

test('TC-creator-rebuilds-team-04 prints every line in order with the reference value, the team value, the verdict and the evidence', () => {
  const lines = linesOf(printed.stdout);

  assert.deepEqual(lines.map(({ id }) => id), LINE_IDS);
  assert.equal(LINE_IDS.length, 31);
  for (const line of lines) {
    assert.ok(line.reference, `${line.id} has no reference value`);
    assert.ok(line.team, `${line.id} has no team value`);
    assert.match(line.evidence, /^creator\/build-team: \S/, `${line.id} has no evidence path`);
    assert.ok(['same', 'close', 'missing', 'wrong'].includes(line.verdict), `${line.id}: ${line.verdict}`);
  }
  assert.deepEqual([lineOf(printed.stdout, 'L01').verdict, lineOf(printed.stdout, 'L01').note], ['same', 'named app, not flutter']);
  assert.deepEqual([lineOf(printed.stdout, 'L04').verdict, lineOf(printed.stdout, 'L04').note], ['close', 'qa-mobile and the emulator are missing']);
  assert.equal(lineOf(printed.stdout, 'L20').verdict, 'same');
});

test('TC-creator-rebuilds-team-04 the score is round(100 * points / (2 * lines))', () => {
  const verdicts = linesOf(printed.stdout).map(({ verdict }) => verdict);
  const points = verdicts.reduce((sum, verdict) => sum + { same: 2, close: 1, missing: 0, wrong: 0 }[verdict], 0);

  assert.equal(scoreOf(['same', 'close', 'missing']), 50);
  assert.match(printed.stdout, new RegExp(`^score ${Math.round((100 * points) / 62)}: ${points} of 62 points over 31 lines$`, 'm'));
});

test('TC-creator-rebuilds-team-04 a team with app on app/ alone misses office/ in L01', () => {
  const alone = renderedTeam(caseSpec(['app/']));

  const result = runScore(scoreArgs(reference, alone));

  assert.equal(lineOf(result.stdout, 'L01').verdict, 'missing');
  assert.match(lineOf(result.stdout, 'L01').note, /office\//);
});

test('TC-creator-rebuilds-team-05 exits 0 only while every missing or wrong line is accepted, else 1 listing them', () => {
  const open = linesOf(printed.stdout).filter(({ verdict }) => verdict === 'missing' || verdict === 'wrong').map(({ id }) => id);
  assert.ok(open.length >= 1, printed.stdout);
  assert.equal(printed.status, 1);
  assert.equal(unresolvedIn(printed.stdout), open.join(', '));

  const all = open.map((id) => ({ id, reason: 'follow-up', date: '2026-11-20' }));
  const accepted = runScore(scoreArgs(reference, team, ['--checklist', checklistFile(all)]));
  assert.equal(accepted.status, 0, accepted.stdout);
  assert.equal(unresolvedIn(accepted.stdout), 'none');

  const allButOne = runScore(scoreArgs(reference, team, ['--checklist', checklistFile(all.slice(1))]));
  assert.equal(allButOne.status, 1);
  assert.equal(unresolvedIn(allButOne.stdout), open[0]);
});

test('TC-creator-rebuilds-team-05 a reviewer that can write makes L07 wrong', () => {
  const writing = renderedTeam(caseSpec());
  editOnBranch(writing, '.claude/agents/reviewer.md', (text) => text.replace(/^tools: .*$/m, 'tools: Read, Write'));

  const result = runScore(scoreArgs(reference, writing));

  assert.equal(lineOf(result.stdout, 'L07').verdict, 'wrong');
  assert.equal(result.status, 1);
  assert.match(unresolvedIn(result.stdout), /\bL07\b/);
});

test('TC-creator-rebuilds-team-05 an acceptance without a reason or the owner date, or for a line now same, is refused', () => {
  const open = linesOf(printed.stdout).filter(({ verdict }) => verdict === 'missing' || verdict === 'wrong').map(({ id }) => ({ id, reason: 'follow-up', date: '2026-11-20' }));
  for (const broken of [{ ...open[0], reason: '' }, { id: open[0].id, reason: 'follow-up' }]) {
    const result = runScore(scoreArgs(reference, team, ['--checklist', checklistFile([broken, ...open.slice(1)])]));
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp(`^refused: ${broken.id}: an acceptance needs a reason and the owner's date$`, 'm'));
  }

  const stale = runScore(scoreArgs(reference, team, ['--checklist', checklistFile([...open, { id: 'L07', reason: 'follow-up', date: '2026-11-20' }])]));
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /^refused: L07 is same; its acceptance is stale$/m);
});

test('TC-creator-rebuilds-team-05 a reference missing a category is refused by its name', () => {
  const broken = referenceFixture(({ board, ...rest }) => rest);

  const result = runScore(scoreArgs(broken, team));

  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), 'the reference has no board category');
});

test('TC-creator-rebuilds-team-05 two runs on the same input print the same bytes', () => {
  const again = runScore(scoreArgs(reference, team));

  assert.equal(again.stdout, printed.stdout);
  assert.equal(again.status, printed.status);
});
