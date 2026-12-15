import { buildOn, changedOn, goProject, markedLoop, proposeOn, specOn } from './support.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, test } from 'node:test';
import { statusOf } from '../../setup/kit-check/named-kit.mjs';
import { branchesOf, git, removeTempFolders } from '../../support.mjs';

after(removeTempFolders);

const TEAM_RECORD = '.claude/autopilot-team.lock.json';
const BRANCH = 'creator/build-team';
const WRITTEN = [
  ...['core', 'docs', 'fixer', 'reviewer', 'test-designer'].map((name) => `.claude/agents/${name}.md`),
  '.claude/settings.json',
  '.github/pull_request_template.md',
  'CLAUDE.md',
  'docs/workflow/autopilot.md',
  'docs/workflow/autopilot/failure-block.md',
  'docs/workflow/team.md',
  'docs/workflow/test-cases.md',
];

test('TC-described-kit-01 a team is built and proposed on a kit with the core alone, pinned by a commit', () => {
  const { marker, kit } = markedLoop();
  const spec = specOn(kit);
  const project = goProject();
  const { repo } = project;
  const main = git(['rev-parse', 'main'], repo);

  const built = buildOn(repo, spec);
  const proposed = proposeOn(repo);

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  const answer = JSON.parse(built.stdout);
  assert.deepEqual(answer.written.sort(), WRITTEN);
  assert.deepEqual([answer.gitignoreAdded, 'kitCommit' in answer], [['.loop/'], false]);
  assert.deepEqual(changedOn(repo, BRANCH), [...WRITTEN, TEAM_RECORD, '.gitignore'].sort());
  const shown = (path) => git(['show', `${BRANCH}:${path}`], repo);
  assert.equal(shown('.gitignore'), '.loop/');
  assert.deepEqual(JSON.parse(shown(TEAM_RECORD)).spec.kit, spec.kit);
  assert.equal(JSON.parse(proposed.stdout.split('\n')[0]).form, 'not checked: the kit has no form check');
  assert.equal(proposed.pulls.length, 1);
  const lines = proposed.pulls[0].body.split('\n');
  assert.ok(lines.includes('- The form rules were not checked by a tool: the kit has no form check, so the author and the reviewer check them by reading.'));
  assert.ok(lines.includes(`- The team runs on the kit \`${kit.url}\` at \`${kit.commit}\`. A static check found in it everything its profile names, and none of its code was run.`));
  assert.deepEqual([git(['branch', '--show-current'], repo), git(['rev-parse', 'main'], repo), statusOf(repo)], ['main', main, '']);
  assert.deepEqual(branchesOf(repo), [BRANCH, 'main']);
  assert.equal(existsSync(marker), false);
  assert.deepEqual([built.left, proposed.left], [[], []]);
});
