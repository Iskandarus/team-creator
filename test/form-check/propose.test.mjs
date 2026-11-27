import { FORM_LINE, branchesOf, buildRecord, bytesAt, formLineOf, git, projectWithOrigin, proposeWithPulls, removeTempFolders, runBuild, sha256, specOf } from './support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';

after(removeTempFolders);

const BRANCH = 'creator/build-team';
const CONFIG = 'autopilot.config.json';
const TASK_REFERENCE = ['#', '12'].join('');

function builtProject(board) {
  const project = projectWithOrigin();
  const built = runBuild({ ...specOf('go-cli'), project: { ...specOf('go-cli').project, board } }, project.repo);
  assert.equal(built.status, 0, built.stderr);
  return project;
}

test('TC-form-check-without-board-01 propose on a team with no board runs the form check and reports clean', () => {
  const { repo } = builtProject({ owner: 'example' });

  const { run, result, pulls } = proposeWithPulls(repo);

  assert.equal(run.status, 0, run.stderr);
  assert.equal(result.form, 'clean');
  const opened = pulls();
  assert.equal(opened.length, 1);
  assert.ok(opened[0].body.split('\n').includes(`${FORM_LINE}clean.`), formLineOf(opened[0].body));
  assert.deepEqual(JSON.parse(git(['show', `${BRANCH}:${CONFIG}`], repo)).project, { owner: 'example' });
});

for (const [label, board] of [['no number', { owner: 'example' }], ['number 17', { owner: 'example', number: 17 }]]) {
  test(`TC-form-check-without-board-02 the stand-in number never reaches git, with ${label} on the board`, () => {
    const { repo, origin } = builtProject(board);

    const { run, result } = proposeWithPulls(repo);

    assert.equal(run.status, 0, run.stderr);
    assert.equal(result.form, 'clean');
    const recorded = buildRecord(repo).hashes[CONFIG];
    const local = bytesAt(join(repo, '.git'), BRANCH, CONFIG);
    assert.equal(sha256(local), recorded);
    assert.equal(sha256(bytesAt(origin, BRANCH, CONFIG)), recorded);
    assert.deepEqual(JSON.parse(local.toString('utf8')).project, board);
    assert.equal(git(['branch', '--show-current'], repo), 'main');
    assert.equal(git(['status', '--porcelain'], repo), '');
    assert.equal(git(['stash', 'list'], repo), '');
    assert.equal(git(['worktree', 'list'], repo).split('\n').length, 1);
    assert.deepEqual(branchesOf(repo), [BRANCH, 'main']);
    assert.equal(git(['log', '--format=%H', `main..${BRANCH}`, '--', CONFIG], repo).split('\n').filter(Boolean).length, 1);
  });
}

test('TC-form-check-without-board-03 a finding in the files the project had is the check\'s own FAILED line', () => {
  const project = projectWithOrigin();
  writeFileSync(join(project.repo, 'README.md'), `# csvtidy\n\nCleans CSV files. Fixes ${TASK_REFERENCE}.\n`);
  git(['commit', '-q', '-am', 'Say what the tool fixes'], project.repo);
  git(['push', '-q', 'origin', 'main'], project.repo);
  assert.equal(runBuild(specOf('go-cli'), project.repo).status, 0);

  const { run, result, pulls } = proposeWithPulls(project.repo);

  assert.equal(run.status, 0, run.stderr);
  assert.ok(result.form.startsWith('FAILED: repo form, 1 finding(s).'), result.form);
  assert.ok(!result.form.includes('did not run'), result.form);
  const line = formLineOf(pulls()[0].body);
  assert.ok(line.startsWith(`${FORM_LINE}FAILED: repo form, 1 finding(s).`), line);
});
