import { git, removeTempFolders, specOf, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import { BRANCH, RUNS, recordedRuns, regate, renderTeam } from '../../compare/gate.mjs';
import { runScore } from './support.mjs';

after(removeTempFolders);

const REFERENCE = fileURLToPath(new URL('../../runs/tgrm-rebuild-client/reference.json', import.meta.url));

function recordedRun() {
  const run = join(tempFolder('gate-run-'), 'fixture-run');
  mkdirSync(run);
  copyFileSync(REFERENCE, join(run, 'reference.json'));
  writeFileSync(join(run, 'spec.json'), JSON.stringify(specOf('worked-example')));
  const repo = renderTeam(specOf('worked-example'), tempFolder('gate-record-'));
  const scored = runScore(['--reference', REFERENCE, '--team', repo, '--branch', BRANCH, '--out', run]);
  assert.match(scored.stdout, /^score \d+/m, scored.stderr);
  return run;
}

function withoutMobileTester(spec, folder) {
  const repo = renderTeam(spec, folder);
  git(['switch', '-q', BRANCH], repo);
  git(['rm', '-q', '.claude/agents/qa-mobile.md'], repo);
  git(['commit', '-q', '-m', 'Drop the mobile tester'], repo);
  git(['switch', '-q', 'main'], repo);
  return repo;
}

test('TC-creator-rebuilds-team-06 every recorded run built again with the current build scores no lower than recorded', (t) => {
  const runs = recordedRuns();
  for (const run of runs.filter(({ scored }) => scored)) {
    const result = regate(run.folder);
    t.diagnostic(`${run.name}: score ${result.score}, recorded ${result.recorded}${result.liveDue ? '; SKILL.md, guide.md or references/ changed since the run was recorded, and a live run is made when a task names it' : ''}`);
    assert.ok(result.ok, `${run.name}: ${result.said}`);
    assert.ok(result.score >= result.recorded);
  }
  const liveOnly = runs.filter(({ scored }) => !scored).map(({ name }) => name);
  for (const name of ['book-club-client', 'csvtidy-developer', 'csvtidy-edit', 'empty-repo']) assert.ok(liveOnly.includes(name), `${name} is not listed as live only`);
});

test('the recorded tgrm-rebuild-client run scores 95 under the current scorer and reference, with every line as recorded', () => {
  const result = regate(join(RUNS, 'tgrm-rebuild-client'));

  assert.deepEqual([result.score, result.recorded, result.moved], [95, 95, []]);
});

test('TC-creator-rebuilds-team-06 a recorded run keeps its score under the same build', () => {
  const run = recordedRun();

  const result = regate(run);

  assert.equal(result.ok, true, result.said);
  assert.equal(result.score, result.recorded);
  assert.deepEqual(result.down, []);
});

test('TC-creator-rebuilds-team-06 a build that drops qa-mobile.md fails naming L04, close < same and both scores', () => {
  const run = recordedRun();

  const result = regate(run, { render: withoutMobileTester });

  assert.equal(result.ok, false);
  assert.ok(result.down.some(({ id, from, to }) => id === 'L04' && from === 'same' && to === 'close'), JSON.stringify(result.down));
  assert.ok(result.moved.some(({ id, to }) => id === 'L04' && to === 'close'), JSON.stringify(result.moved));
  assert.match(result.said, /\bL04 close < same\b/);
  assert.match(result.said, new RegExp(`score ${result.score}, recorded ${result.recorded}$`));
  assert.ok(result.score < result.recorded);
});

test('TC-creator-rebuilds-team-06 a run folder with only its answers is live only and not scored', () => {
  const folder = tempFolder('gate-runs-');
  mkdirSync(join(folder, 'answers-only'));
  writeFileSync(join(folder, 'answers-only', 'answers.md'), '# Answers\n');

  assert.deepEqual(recordedRuns(folder).map(({ name, scored }) => [name, scored]), [['answers-only', false]]);
});
