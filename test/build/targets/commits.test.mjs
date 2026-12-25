import { emptyRepo, git, projectWithOrigin, removeTempFolders, runBuild, runPropose, specOf } from '../../support.mjs';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { buildAndPropose, editSpec, mergedProject } from '../../edit/support.mjs';
import { proposeWithPulls } from '../../form-check/support.mjs';
import { commitsOf, titlesOf } from './support.mjs';

after(removeTempFolders);

const BRANCH = 'creator/build-team';
const AGENTS = "Add the team's agents and its Claude Code settings";
const RULES = 'Add the rules of the work in CLAUDE.md';
const TITLES = [
  "Ignore the autopilot's state folder .autopilot/",
  AGENTS,
  RULES,
  'Add the workflow docs of the team',
  'Add the issue and pull request templates',
  'Add the autopilot kit configuration and the roadmap server',
];
const AGENT_FILES = [
  '.claude/agents/core.md',
  '.claude/agents/docs.md',
  '.claude/agents/fixer.md',
  '.claude/agents/reviewer.md',
  '.claude/agents/test-designer.md',
  '.claude/autopilot-team.lock.json',
  '.claude/settings.json',
];

const filesIn = (commits, title) => commits.find((commit) => commit.title === title).files;

test('TC-render-targets-02 a team is proposed in six commits, each with its own files', () => {
  const { repo } = projectWithOrigin();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const { run, pulls } = proposeWithPulls(repo);

  assert.equal(run.status, 0, run.stderr);
  const commits = commitsOf(repo, BRANCH);
  assert.deepEqual(titlesOf(commits), TITLES);
  assert.deepEqual(commits[1].files, AGENT_FILES);
  assert.deepEqual(commits[5].files, ['.mcp.json', 'autopilot.config.json']);
  assert.deepEqual(pulls().map(({ title }) => title), ['Add the team of agents, its rules, workflow and configuration']);
});

test('TC-render-targets-02 a project that keeps its own CLAUDE.md has no commit of it, and the aside goes with the agents', () => {
  const { repo } = projectWithOrigin();
  writeFileSync(join(repo, 'CLAUDE.md'), '# Our rules\n');
  git(['add', 'CLAUDE.md'], repo);
  git(['commit', '-q', '-m', 'Add our rules'], repo);
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const { run } = proposeWithPulls(repo);

  assert.equal(run.status, 0, run.stderr);
  const commits = commitsOf(repo, BRANCH);
  assert.deepEqual(titlesOf(commits), TITLES.filter((title) => title !== RULES));
  assert.deepEqual(filesIn(commits, AGENTS), ['.claude/CLAUDE.md', ...AGENT_FILES]);
});

test('TC-render-targets-02 an empty repository with no remote gets the same six commits and its README last', () => {
  const repo = emptyRepo();
  assert.equal(runBuild(specOf('go-cli'), repo).status, 0);

  const run = runPropose(repo);

  assert.equal(run.status, 1);
  assert.match(run.stderr, /^The project has no remote origin: /);
  assert.deepEqual(titlesOf(commitsOf(repo, BRANCH)), [...TITLES, 'Add a README that says what the project is']);
});

test('TC-render-targets-03 an edit is proposed in the commits of the parts it changes', () => {
  const { repo } = mergedProject(specOf('go-cli'));

  const { built, proposed, pulls } = buildAndPropose(repo, editSpec());

  assert.equal(built.status, 0, built.stderr);
  assert.equal(proposed.status, 0, proposed.stderr);
  assert.deepEqual(titlesOf(commitsOf(repo, 'creator/edit-team')), [
    "Update the team's agents, its settings and the creator's record",
    'Update the rules of the work in CLAUDE.md',
    'Update the workflow docs of the team',
    'Update the autopilot kit configuration and the roadmap server',
  ]);
  assert.deepEqual(pulls().map(({ title }) => title), ["Update the team of agents from the owner's new answers"]);
});
