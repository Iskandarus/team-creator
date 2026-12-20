import { commonDir, git, removeTempFolders, runBuild, specOf } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { keptFindings } from '../../../../compare/files/kept.mjs';
import { sha256 } from '../../../edit/support.mjs';
import { BRANCH, CLAUDE_LINES, GITIGNORE, RULES_LINE, STATE_LINE, buildResult, built, faultEnv, onBranch, projectWith, proposed, textIn } from '../support.mjs';

after(removeTempFolders);

const IGNORES_CLAUDE = '.claude/*\n!.claude/skills/\n';
const FAILED_CALL = /git check-ignore failed: fatal: the test failed this git call/;
const TEAM_PATHS = ['CLAUDE.md', 'autopilot.config.json', '.claude/agents/core.md', '.claude/autopilot-team.lock.json'];

const porcelain = (repo) => git(['status', '--porcelain', '--untracked-files=all'], repo);

const filesIn = (folder) => (existsSync(folder) ? readdirSync(folder) : []);

/** Asserts the build left `repo` as `before` saw it: no team file, no spec copy or result beside the journal, no decisions file. */
function nothingWritten(repo, before) {
  assert.equal(porcelain(repo), before);
  for (const path of TEAM_PATHS) assert.equal(existsSync(join(repo, path)), false, `${path} was written`);
  const creator = filesIn(join(commonDir(repo), 'autopilot', 'creator'));
  for (const name of ['build-result.json', 'team-spec.json']) assert.equal(creator.includes(name), false, `${name} was written`);
  assert.deepEqual(filesIn(join(commonDir(repo), 'autopilot', 'decisions')), []);
}

/** The faults of a git probe: the project each needs, the environment of its build, and what the build must print and leave. */
const FAULTS = [
  {
    label: '(a) a gitlink at .claude',
    project: () => {
      const project = projectWith();
      git(['update-index', '--add', '--cacheinfo', `160000,${project.main},.claude`], project.repo);
      git(['commit', '-q', '-m', 'Add the agents as a submodule'], project.repo);
      return project;
    },
    stderr: /git check-ignore failed: fatal: Pathspec '\.claude\/[^']+' is in submodule '\.claude'/,
    gitignore: null,
    remove: (repo) => {
      git(['rm', '-q', '--cached', '.claude'], repo);
      git(['commit', '-q', '-m', 'Drop the submodule'], repo);
      return undefined;
    },
  },
  { label: '(b) the state probe', project: () => projectWith(), env: faultEnv('state'), stderr: FAILED_CALL, gitignore: null, remove: () => undefined },
  { label: '(c) the first git status', project: () => projectWith('node_modules/\n'), env: faultEnv('status'), stderr: /git status failed/, gitignore: 'node_modules/\n' },
  { label: '(d) the check of the appended lines for .claude/', project: () => projectWith(IGNORES_CLAUDE), env: faultEnv('claude'), stderr: FAILED_CALL, gitignore: IGNORES_CLAUDE },
];

/** A project of `fault` after a go-cli build that failed on it, checked to have written nothing. */
function failedBuild(fault) {
  const { repo } = fault.project();
  const before = porcelain(repo);

  const result = runBuild(specOf('go-cli'), repo, fault.env);

  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, fault.stderr);
  nothingWritten(repo, before);
  if (fault.gitignore === null) assert.equal(existsSync(join(repo, GITIGNORE)), false);
  else assert.equal(textIn(repo), fault.gitignore);
  return repo;
}

test('TC-decide-gitignore-first-01 a project with its own CLAUDE.md and a .gitignore that ignores .claude/* gets the six lines, and the team is proposed', () => {
  const { repo } = projectWith(IGNORES_CLAUDE);
  writeFileSync(join(repo, 'CLAUDE.md'), '# Own rules\n');
  git(['add', 'CLAUDE.md'], repo);
  git(['commit', '-q', '-m', 'Keep the rules'], repo);
  const lines = [...CLAUDE_LINES, '!.claude/CLAUDE.md', RULES_LINE, STATE_LINE];
  const text = `${IGNORES_CLAUDE}${lines.map((line) => `${line}\n`).join('')}`;

  assert.deepEqual(built(repo).gitignoreAdded, lines);
  assert.equal(textIn(repo), text);
  assert.deepEqual(buildResult(repo).gitignore, { added: lines, hash: sha256(text) });

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  for (const path of ['.claude/CLAUDE.md', '.claude/agents/core.md', '.claude/autopilot-team.lock.json']) assert.notEqual(onBranch(repo, path), null, `${path} is not on the branch`);
  assert.deepEqual(keptFindings(repo, { branch: BRANCH }), []);
});

for (const fault of FAULTS) {
  test(`TC-decide-gitignore-first-02 a git probe that fails, ${fault.label}, stops the build before it writes anything`, () => {
    failedBuild(fault);
  });
}

for (const fault of FAULTS.filter(({ remove }) => remove !== undefined)) {
  test(`TC-decide-gitignore-first-03 the build after a failed one, ${fault.label}, with the fault removed, writes the team and records every file`, () => {
    const repo = failedBuild(fault);

    const result = runBuild(specOf('go-cli'), repo, fault.remove(repo));

    assert.equal(result.status, 0, result.stderr);
    const answer = JSON.parse(result.stdout);
    assert.deepEqual(answer.kept, []);
    for (const path of ['CLAUDE.md', '.claude/agents/core.md', '.claude/settings.json']) assert.ok(answer.written.includes(path), `${path} is not written`);
    const record = buildResult(repo);
    for (const path of answer.written) assert.equal(typeof record.hashes[path], 'string', `no hash for ${path}`);
    assert.equal(typeof record.recordHash, 'string');
  });
}

test('TC-decide-gitignore-first-04 an untracked .gitignore that git ignores gains no line, and propose neither names nor commits it', () => {
  const { repo } = projectWith();
  const text = 'owner-untracked/\n.gitignore\n';
  writeFileSync(join(repo, GITIGNORE), text);
  assert.equal(spawnSync('git', ['check-ignore', '-q', GITIGNORE], { cwd: repo }).status, 0);

  assert.deepEqual(built(repo).gitignoreAdded, []);
  assert.equal(textIn(repo), text);
  assert.equal(buildResult(repo).gitignore, null);

  const result = proposed(repo);

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stderr, /Uncommitted changes/);
  assert.equal(git(['ls-tree', '--name-only', BRANCH, '--', GITIGNORE], repo), '');
  assert.ok(!result.body().includes('### Lines added to `.gitignore`'), result.body());
});
