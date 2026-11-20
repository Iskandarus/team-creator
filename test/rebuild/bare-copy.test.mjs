import { TEMP, git, removeTempFolders, tempFolder } from '../support.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import { bareCopy } from '../../live/rebuild/bare-copy.mjs';

after(removeTempFolders);

const READ = fileURLToPath(new URL('../../edit/read.mjs', import.meta.url));

const PRODUCT = ['README.md', 'app/lib/main.dart', 'docs/design/mockups/a.html', 'docs/ops/release.md', '.github/workflows/app-checks.yml', 'scripts/qa/type-secret.mjs', 'scripts/db-check/run.mjs'];
const TEAM = ['CLAUDE.md', 'AGENTS.md', '.claude/agents/flutter.md', '.claude/skills/team/SKILL.md', '.claude/settings.json', '.mcp.json', 'docs/workflow/team.md', 'docs/ops/service.md', 'docs/ops/add-project.md', '.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/task.md', 'autopilot.config.json', 'scripts/team-plugin/x.mjs', 'plugins/example-team/p.json', 'scripts/autopilot/test/own.test.mjs'];
const LOCKED = ['scripts/autopilot/relay.mjs', 'scripts/check-repo-form.mjs', '.githooks/commit-msg'];
const README = '# TG Resource Manager\r\n\r\nA resource manager.\n';

function sourceRepo() {
  const repo = join(tempFolder('rebuild-source-'), 'tg-resource-manager');
  const origin = join(dirname(repo), 'origin.git');
  mkdirSync(repo);
  git(['init', '-q', '--bare', '-b', 'main', origin], dirname(repo));
  git(['init', '-q', '-b', 'main'], repo);
  for (const [key, value] of [['user.name', 'Test Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  const files = { ...Object.fromEntries([...PRODUCT, ...TEAM, ...LOCKED].map((path) => [path, `${path}\n`])), 'README.md': README };
  files['autopilot-kit.lock.json'] = `${JSON.stringify({ source: 'kit', tag: 'v5', commit: 'abc', files: Object.fromEntries(LOCKED.map((path) => [path, '0'.repeat(64)])) }, null, 2)}\n`;
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(repo, dirname(path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Start the project'], repo);
  git(['remote', 'add', 'origin', origin], repo);
  return repo;
}

test('TC-creator-rebuilds-team-01 the bare copy keeps the product in a new repository with one commit and leaves out the team', () => {
  const source = sourceRepo();
  const root = join(TEMP, 'runs');
  const home = join(TEMP, 'home');

  const { repo } = bareCopy({ source, commit: 'HEAD', root, home });

  assert.equal(basename(repo), 'tg-resource-manager');
  assert.equal(dirname(dirname(repo)), root);
  assert.equal(git(['rev-list', '--count', 'main'], repo), '1');
  assert.equal(git(['branch', '--show-current'], repo), 'main');
  assert.equal(git(['remote'], repo), '');
  assert.equal(existsSync(join(repo, '.git', 'autopilot')), false);
  assert.deepEqual(git(['ls-files'], repo).split('\n').sort(), [...PRODUCT].sort());
  assert.deepEqual(readFileSync(join(repo, 'README.md')), readFileSync(join(source, 'README.md')));
  const read = spawnSync(process.execPath, [READ, '--target', repo], { cwd: repo, encoding: 'utf8' });
  assert.equal(read.status, 0, read.stderr);
  const team = JSON.parse(read.stdout);
  assert.equal(team.mode, 'build');
  assert.equal(team.record, null);
  assert.deepEqual(team.edited, []);
});

test('TC-creator-rebuilds-team-01 a root inside the home folder is refused and nothing is made', () => {
  const source = sourceRepo();
  const root = join(homedir(), `creator-rebuild-refused-${process.pid}-${Date.now()}`);

  assert.throws(() => bareCopy({ source, commit: 'HEAD', root }), { message: `the run must live outside the home folder: ${root}` });
  assert.equal(existsSync(root), false);
});

test('TC-creator-rebuilds-team-01 a source that is not a git repository is refused by its path', () => {
  const source = tempFolder('rebuild-not-git-');
  const root = join(TEMP, 'runs-refused');

  assert.throws(() => bareCopy({ source, commit: 'HEAD', root, home: join(TEMP, 'home') }), { message: `the source is not a git repository: ${source}` });
  assert.equal(existsSync(root), false);
  assert.deepEqual(readdirSync(source), []);
});
