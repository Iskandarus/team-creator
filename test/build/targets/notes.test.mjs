import { emptyRepo, git, projectWithOrigin, removeTempFolders, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { propose } from '../../../build/propose.mjs';
import { proposalBody } from '../../../build/render/body.mjs';
import { isTeamPath } from '../../../build/render/files.mjs';
import { proposeEdit } from '../../../edit/propose.mjs';
import { setupEnvironment } from '../../setup/support.mjs';
import { NOTES_COMMIT, NOTES_FILE, TARGETS, commitsOf, put, titlesOf, writeForTargets } from './support.mjs';

after(removeTempFolders);

const BRANCH = 'creator/build-team';
const PHRASE = 'the rules of the work in `CLAUDE.md`, the notes of `notes/`, the workflow docs of';

/** What `run` answers with `env` as the environment of this process. */
function within(env, run) {
  const before = { ...process.env };
  Object.assign(process.env, env);
  try {
    return run();
  } finally {
    for (const name of Object.keys(process.env)) if (!Object.hasOwn(before, name)) delete process.env[name];
    Object.assign(process.env, before);
  }
}

test('TC-render-targets-04 a second target has its commit after those of Claude Code', () => {
  const repo = emptyRepo();
  writeForTargets(repo);

  const result = propose(repo, 'main', { targets: TARGETS });

  assert.match(result.reason, /^The project has no remote origin: /);
  const commits = commitsOf(repo, BRANCH);
  const at = titlesOf(commits).indexOf(NOTES_COMMIT);
  assert.deepEqual(commits[at], { title: NOTES_COMMIT, files: [NOTES_FILE] });
  assert.equal(commits[at - 1].title, 'Add the rules of the work in CLAUDE.md');
  assert.equal(commits[at + 1].title, 'Add the workflow docs of the team');
});

test('TC-render-targets-04 the first paragraph of the description names the files of a second target after the rules', () => {
  const body = proposalBody({ spec: specOf('go-cli'), build: {}, form: 'clean', targets: TARGETS });

  assert.ok(body.split('\n')[2].includes(PHRASE), body.split('\n')[2]);
});

test('TC-render-targets-04 a path of a second target is of the team only when that target is named', () => {
  assert.deepEqual([isTeamPath(NOTES_FILE, { targets: TARGETS }), isTeamPath(NOTES_FILE)], [true, false]);
  assert.deepEqual([isTeamPath('.claude/agents/core.md', { targets: TARGETS }), isTeamPath('.claude/agents/core.md')], [true, true]);
});

test('the pull request of a proposal for two targets has the phrase of the second one', () => {
  const { repo } = projectWithOrigin();
  writeForTargets(repo);
  const fake = setupEnvironment();

  const result = within(fake.env, () => propose(repo, 'main', { targets: TARGETS }));

  assert.equal(result.ok, true, result.reason);
  assert.ok(fake.model().pulls[0].body.includes(PHRASE));
});

test('an edit for two targets has the commit of the second one after those of Claude Code', () => {
  const repo = emptyRepo();
  const hashes = Object.fromEntries(['CLAUDE.md', NOTES_FILE, 'docs/workflow/team.md'].map((path) => [path, put(repo, path, 'text\n')]));

  proposeEdit(repo, 'main', { base: git(['rev-parse', 'HEAD'], repo), written: Object.keys(hashes), hashes }, null, { targets: TARGETS });

  assert.deepEqual(titlesOf(commitsOf(repo, 'creator/edit-team')), ['Update the rules of the work in CLAUDE.md', 'Update the notes of the team', 'Update the workflow docs of the team']);
});
